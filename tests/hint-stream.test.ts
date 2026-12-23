import assert from "node:assert/strict";
import test from "node:test";
import { createHintParser } from "../lib/hint-stream.ts";

test("parses split streaming events", () => {
  const updates: string[] = [];
  const parser = createHintParser((text) => updates.push(text));
  parser.push('event: delta\ndata: {"text":"Go');
  parser.push(' "}\n\nevent: delta\ndata: {"text":"left"}\n\nevent: done\ndata: {}\n\n');
  parser.finish();
  assert.deepEqual(updates, ["Go ", "Go left"]);
});

test("reports provider and incomplete stream errors", () => {
  const parser = createHintParser(() => {});
  assert.throws(() => parser.push('event: error\ndata: {"error":"Unavailable"}\n\n'), /Unavailable/);
  assert.throws(() => createHintParser(() => {}).finish(), /unexpectedly/);
});