import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../app/api/hint/route.ts";

const board = [2, 4, null, null, ...Array(12).fill(null)];
const request = (body: unknown = { board }, options: RequestInit = {}) => new Request("http://localhost/api/hint", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), ...options,
});

test("hint endpoint validates, streams, limits, and handles failures", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.MOONSHOT_AI_API_KEY;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.MOONSHOT_AI_API_KEY;
    else process.env.MOONSHOT_AI_API_KEY = originalKey;
  });
  delete process.env.MOONSHOT_AI_API_KEY;
  assert.equal((await POST(request())).status, 503);
  assert.equal((await POST(request({ board: Array(15).fill(null) }))).status, 400);
  assert.equal((await POST(request({ board: [3, ...board.slice(1)] }))).status, 400);
  assert.equal((await POST(request({}, { body: "{" }))).status, 400);
  assert.equal((await POST(request({}, { body: " ".repeat(4097) }))).status, 413);
  assert.equal((await POST(request({}, { headers: { "content-type": "text/plain" } }))).status, 415);
  assert.equal((await POST(request({}, { headers: { "content-type": "application/json", origin: "https://evil.example" } }))).status, 403);

  process.env.MOONSHOT_AI_API_KEY = "secret";
  let upstreamSignal: AbortSignal | undefined;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.moonshot.ai/v1/chat/completions");
    assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer secret");
    const payload = JSON.parse(init?.body as string);
    assert.equal(payload.model, "kimi-thinking-preview");
    assert.match(payload.messages[0].content, /2,4,null,null\nnull,null,null,null/);
    assert.equal(payload.stream, true);
    upstreamSignal = init?.signal as AbortSignal;
    const encoder = new TextEncoder();
    return new Response(new ReadableStream({ start(controller) {
      for (const part of ['data: {"choices":[{"delta":{"reasoning_content":"think"}}]}\r', '\n\r\ndata: {"choices":[{"delta":{"content":"LEFT"}}]}\n\ndata: [DONE]\n\n']) controller.enqueue(encoder.encode(part));
      controller.close();
    } }));
  };
  const response = await POST(request());
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type")!, /text\/event-stream/);
  const text = await response.text();
  assert.match(text, /event: delta\ndata: {"type":"reasoning_content","text":"think"}/);
  assert.match(text, /event: delta\ndata: {"type":"content","text":"LEFT"}/);
  assert.match(text, /event: done\ndata: {}/);
  assert.ok(!text.includes("secret"));
  assert.equal(upstreamSignal?.aborted, true);

  globalThis.fetch = async () => new Response("secret provider error", { status: 401 });
  const failure = await POST(request());
  assert.equal(failure.status, 502);
  assert.ok(!(await failure.text()).includes("secret"));
  globalThis.fetch = async () => new Response('data: {"error":"secret"}\n\n');
  const broken = await POST(request());
  assert.match(await broken.text(), /event: error\ndata: {"error":"Hint stream failed\."}/);

  let canceled = false;
  globalThis.fetch = async (_url, init) => {
    upstreamSignal = init?.signal as AbortSignal;
    return new Response(new ReadableStream({ cancel() { canceled = true; } }));
  };
  const first = await POST(request());
  const second = await POST(request());
  assert.equal((await POST(request())).status, 429);
  await first.body!.cancel();
  assert.equal(upstreamSignal?.aborted, false);
  assert.equal(canceled, true);
  await second.body!.cancel();
  const client = new AbortController();
  const disconnected = await POST(request({ board }, { signal: client.signal }));
  client.abort();
  assert.equal(upstreamSignal?.aborted, true);
  await disconnected.body!.cancel();

  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("secret")));
  });
  const pending = POST(request());
  await new Promise<void>((resolve) => setImmediate(resolve));
  t.mock.timers.tick(30_000);
  assert.equal((await pending).status, 504);

  globalThis.fetch = async () => new Response(new ReadableStream({}));
  const stalled = await POST(request());
  const streamed = stalled.text();
  t.mock.timers.tick(30_000);
  assert.match(await streamed, /event: error\ndata: {"error":"Hint request timed out\."}/);

  globalThis.fetch = async () => new Response("failure", { status: 500 });
  for (let i = 0; i < 2; i++) assert.equal((await POST(request())).status, 502);
  assert.equal((await POST(request())).status, 429);
});