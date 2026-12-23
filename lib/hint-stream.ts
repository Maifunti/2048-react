export function createHintParser(onText: (text: string) => void) {
  let buffer = "";
  let text = "";
  let done = false;
  return {
    push(chunk: string) {
      buffer += chunk;
      let end: number;
      while ((end = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end).replace(/^\r?\n\r?\n/, "");
        const lines = frame.split(/\r?\n/);
        const event = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
        const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (!data) continue;
        const payload = JSON.parse(data);
        if (event === "error") throw new Error(typeof payload.error === "string" ? payload.error : "Hint stream failed.");
        if (event === "done") done = true;
        if (event === "delta" && typeof payload.text === "string") { text += payload.text; onText(text); }
      }
    },
    finish() { if (!done) throw new Error("Hint stream ended unexpectedly."); },
  };
}