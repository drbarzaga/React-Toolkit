import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isNpmSpec, parseGroups, mainPackage, parseReadme, shortKey, parseKits } from "./parse.mjs";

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
    { name: "Tools", intro: "Intro", resources: [{ name: "A", url: "https://a.dev/", description: "Does A." }] },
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

test("reads category groups from the table of contents", () => {
  const groups = parseGroups("## Table of Contents\n**UI**\n- [Icons](#icons)\n\n**Data**\n- [Forms & Co](#forms--co)\n## Icons\n**Not a group**\n- [X](#x)");
  assert.deepEqual([...groups], [["Icons", "UI"], ["Forms & Co", "Data"]]);
});

test("rejects anything that is not a package name", () => {
  for (const ok of ["next", "-D vitest", "@emotion/react @emotion/styled", "pdfjs-dist@3"]) assert.ok(isNpmSpec(ok), ok);
  for (const bad of ["", "a; rm -rf ~", "a && b", "$(id)", "--global x", "a  b", "a\nb", "../x"]) assert.ok(!isNpmSpec(bad), bad);
});

test("reads the optional install command and keeps it out of the description", () => {
  const parse = (end) => parseReadme(`## Tools\n- **[B](https://b.dev)**: Does B.${end}`);
  const [one] = parse(" `npm i b @b/react`").categories[0].resources;
  assert.deepEqual(one, { name: "B", url: "https://b.dev", description: "Does B.", npm: "b @b/react" });
  assert.equal(parse(" `npm install -D b`").categories[0].resources[0].npm, "-D b");
  assert.equal(parse("").categories[0].resources[0].npm, undefined);
  assert.match(parse(" `npm i b; rm -rf ~`").errors[0], /README\.md:2 .*not a list of npm packages/);
  assert.match(parse(" `npm i `").errors[0], /README\.md:2 .*not a list of npm packages/);
});

test("the kits linked in the README only hold resources that can be installed", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const resources = parseReadme(readme).categories.flatMap((c) => c.resources);
  // Same as build.mjs: a resource that moved keeps the key of its first address
  const moved = JSON.parse(readFileSync(new URL("moved.json", import.meta.url), "utf8"));
  const key = (r) => shortKey(moved[r.url] ?? r.url);
  const installable = new Set(resources.filter((r) => r.npm).map(key));
  assert.equal(new Set(resources.map(key)).size, new Set(resources.map((r) => r.url)).size, "two resources share a key");
  const kits = [...readme.matchAll(/\?kit=([\w.]+)/g)];
  assert.ok(kits.length > 0);
  for (const [link, keys] of kits) for (const key of keys.split(".")) assert.ok(installable.has(key), `${key} in ${link}`);
});

test("reads the introduction of a category, and only the first line in italics", () => {
  const { categories, errors } = parseReadme("## Tables\n\n*For data-heavy grids.*\n\n*Another.*\n\n- **[A](https://a.dev)**: A grid.\n");
  assert.deepEqual(errors, []);
  assert.equal(categories[0].intro, "For data-heavy grids.");
});

test("the main package is the first one, without flags or versions", () => {
  assert.equal(mainPackage("-D @testing-library/react @testing-library/dom"), "@testing-library/react");
  assert.equal(mainPackage("@scope/name@2.1.0"), "@scope/name");
  assert.equal(mainPackage("zod"), "zod");
});

test("every kit linked in the README has a name and its resources", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const kits = parseKits(readme);
  assert.equal(kits.length, [...readme.matchAll(/\?kit=/g)].length);
  for (const kit of kits) assert.ok(kit.name && kit.holds && kit.keys.length > 1, JSON.stringify(kit));
});
