const MAX_BODY_BYTES = 4096;
const MAX_STREAM_BYTES = 256 * 1024;
const TIMEOUT_MS = 30_000;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;
const MAX_ACTIVE = 2;

let requests: number[] = [];
let active = 0;

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
    return error("Cross-origin requests are not allowed.", 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return error("Expected application/json.", 415);
  }
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
    return error("Request body too large.", 413);
  }

  let input: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return error("Invalid request body.", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        void reader.cancel();
        return error("Request body too large.", 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    input = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return error("Invalid request body.", 400);
  }
  const board = (input && typeof input === "object" && "board" in input) ? input.board : null;
  if (!Array.isArray(board) || board.length !== 16 || !board.every((cell) =>
    cell === null || (Number.isSafeInteger(cell) && cell >= 2 && Number.isInteger(Math.log2(cell)))
  )) return error("Board must contain 16 null or power-of-two tiles.", 400);

  const key = process.env.MOONSHOT_AI_API_KEY;
  if (!key) return error("Hint service is not configured.", 503);
  const now = Date.now();
  requests = requests.filter((time) => now - time < WINDOW_MS);
  if (requests.length >= MAX_REQUESTS || active >= MAX_ACTIVE) {
    return error("Hint service is busy. Please try again later.", 429);
  }
  requests.push(now);
  active++;
  const abort = new AbortController();
  let timedOut = false;
  let finished = false;
  let upstreamReader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const timer = setTimeout(() => { timedOut = true; abort.abort(); void upstreamReader?.cancel(); cleanup(); }, TIMEOUT_MS);
  const onAbort = () => { abort.abort(); void upstreamReader?.cancel(); cleanup(); };
  const cleanup = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onAbort);
    active--;
  };
  request.signal.addEventListener("abort", onAbort, { once: true });
  if (request.signal.aborted) onAbort();
  const rows = Array.from({ length: 4 }, (_, i) => board.slice(i * 4, i * 4 + 4).map((cell) => cell ?? "null").join(",")).join("\n");
  try {
    const upstream = await fetch("https://api.moonshot.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "kimi-thinking-preview",
        messages: [
          { role: "system", content: `You are playing a game of 2048. The current board state is:\n\n\n${rows}` },
          { role: "user", content: "What is the optimal next move? Return only: UP, DOWN, LEFT, or RIGHT" },
        ],
        max_tokens: 2048,
        stream: true,
      }),
      signal: abort.signal,
      cache: "no-store",
    });
    if (!upstream.ok || !upstream.body) {
      abort.abort();
      cleanup();
      return error("Hint provider unavailable.", 502);
    }
    const reader = upstream.body.getReader();
    upstreamReader = reader;
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    let buffer = "";
    let bytes = 0;
    let done = false;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const send = (event: string, data: object) => controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        try {
          while (!done) {
            const part = await reader.read();
            if (part.done) throw new Error("Incomplete stream");
            bytes += part.value.byteLength;
            if (bytes > MAX_STREAM_BYTES) throw new Error("Stream too large");
            buffer += decoder.decode(part.value, { stream: true });
            let end;
            while ((end = buffer.search(/\r?\n\r?\n/)) !== -1) {
              const frame = buffer.slice(0, end);
              buffer = buffer.slice(end).replace(/^\r?\n\r?\n/, "");
              const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
              if (!data) continue;
              if (data === "[DONE]") {
                send("done", {});
                done = true;
                abort.abort();
                cleanup();
                controller.close();
                return;
              }
              const parsed = JSON.parse(data);
              if (parsed.error) throw new Error("Provider error");
              const delta = parsed.choices?.[0]?.delta;
              for (const field of ["reasoning_content", "content"] as const) {
                if (typeof delta?.[field] === "string" && delta[field]) send("delta", { type: field, text: delta[field] });
              }
            }
            if (controller.desiredSize !== null && controller.desiredSize <= 0) return;
          }
        } catch {
          if (!request.signal.aborted) send("error", { error: timedOut ? "Hint request timed out." : "Hint stream failed." });
          abort.abort();
          cleanup();
          controller.close();
        }
      },
      cancel() { abort.abort(); void reader.cancel(); cleanup(); },
    });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
  } catch {
    cleanup();
    return error(timedOut ? "Hint request timed out." : "Hint provider unavailable.", timedOut ? 504 : 502);
  }
}