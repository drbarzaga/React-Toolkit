import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseReadme } from "./parse.mjs";

const ok = "- **[A](https://a.dev/)**: Does A.";

test("the real README is valid", () => {
  const { categories, errors } = parseReadme(readFileSync(new URL("../README.md", import.meta.url), "utf8"));
  assert.deepEqual(errors, []);
  assert.ok(categories.length > 40);
});

test("parses entries and skips non-category sections", () => {
  const { categories, errors } = parseReadme(`## Table of Contents\n- [X](#x)\n## Tools\r\n*Intro*\r\n${ok}\r\n## License\n- MIT`);
  assert.deepEqual(errors, []);
  assert.deepEqual(categories, [
    { name: "Tools", resources: [{ name: "A", url: "https://a.dev/", description: "Does A." }] },
  ]);
});

for (const [why, line] of [
  ["missing description", "- **[B](https://b.dev)**"],
  ["missing space", "- **[B](https://b.dev)**:Does B."],
  ["not bold", "- [B](https://b.dev): Does B."],
  ["unsafe protocol", "- **[B](javascript:alert)**: Does B."],
  ["duplicate URL", "- **[B](http://www.a.dev)**: Does A again."],
]) {
  test(`rejects: ${why}`, () => {
    assert.equal(parseReadme(`## Tools\n${ok}\n${line}`).errors.length, 1);
  });
}
