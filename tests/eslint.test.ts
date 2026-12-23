import assert from "node:assert/strict"
import test from "node:test"
import { ESLint } from "eslint"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const cwd = resolve(dirname(fileURLToPath(import.meta.url)), "..")

async function lint(source: string, fix = false, filePath = "lib/fixture.ts") {
  const eslint = new ESLint({ cwd, fix })

  return (await eslint.lintText(source, { filePath }))[0]
}

test("enforces blank lines after returns without flagging control-flow boundaries", async () => {
  const violations = [
    "function f(value) {\n  if (!value) return null;\n  next();\n}",
    "function f() {\n  return value;\n  next();\n}",
    "function f(value) {\n  switch (value) {\n    case 0: return 0;\n    case 1: return 1;\n  }\n}",
    "function f() {\n  return {\n    value: 1,\n  };\n  next();\n}",
    "function f() {\n  return value; // retained\n  next();\n}",
  ]

  for (const source of violations) {
    const result = await lint(source)

    assert.equal(result.messages.filter(({ ruleId }) => ruleId === "local/blank-line-after-return").length, 1)
  }

  const valid = [
    "function f() {\n  return value;\n\n  next();\n}",
    "function f() {\n  return value;\n}",
    "function f(value) {\n  if (value) return 1;\n  else fallback();\n}",
    "function f(value) {\n  do return value;\n  while (value);\n}",
  ]

  for (const source of valid) {
    const result = await lint(source)

    assert.equal(result.messages.filter(({ ruleId }) => ruleId === "local/blank-line-after-return").length, 0)
  }
})

test("autofix preserves comments and line endings", async () => {
  const source = "function f(value) {\r\n  if (!value) return null; // guard\r\n  return {\r\n    value,\r\n  };\r\n}\r\n"
  const result = await lint(source, true)

  assert.equal(result.output, "function f(value) {\r\n  if (!value) return null // guard\r\n\r\n  return {\r\n    value,\r\n  }\r\n}\r\n")
  assert.equal(result.messages.filter(({ ruleId }) => ruleId === "local/blank-line-after-return").length, 0)
})

test("autofix separates same-line following statements", async () => {
  const source = "function f(value) {\n  if (!value) return null; next();\n}\n"
  const result = await lint(source, true)

  assert.equal(result.output, "function f(value) {\n  if (!value) return null\n\n  next()\n}\n")
  assert.equal(result.messages.filter(({ ruleId }) => ruleId === "local/blank-line-after-return").length, 0)
})

test("removes unnecessary semicolons and preserves required separators", async () => {
  const javascript = await lint("const value = 1;\n", false, "lib/fixture.js")

  assert.equal(javascript.messages.filter(({ ruleId }) => ruleId === "@stylistic/semi").length, 1)

  const source = [
    "const value: number = 1;",
    "function getValue() {",
    "  return value;",
    "}",
    "for (let index = 0; index < 1; index++) {",
    "  consume(index);",
    "}",
    "consume(getValue()); next();",
    "const items = [value];",
    "[items].forEach(consume);",
  ].join("\n") + "\n"
  const result = await lint(source, true)

  assert.equal(result.output, [
    "const value: number = 1",
    "function getValue() {",
    "  return value",
    "}",
    "for (let index = 0; index < 1; index++) {",
    "  consume(index)",
    "}",
    "consume(getValue()); next()",
    "const items = [value];",
    "[items].forEach(consume)",
    "",
  ].join("\n"))
  assert.equal(result.messages.filter(({ ruleId }) => ruleId === "@stylistic/semi").length, 0)
})

test("semicolon fixes coexist with blank-line-after-return fixes", async () => {
  const source = "function f() {\n  return value;\n  next();\n}\n"
  const result = await lint(source, true)

  assert.equal(result.output, "function f() {\n  return value\n\n  next()\n}\n")
  assert.equal(result.messages.filter(({ ruleId }) => ruleId === "local/blank-line-after-return").length, 0)
  assert.equal(result.messages.filter(({ ruleId }) => ruleId === "@stylistic/semi").length, 0)
})