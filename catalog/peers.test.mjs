import assert from "node:assert/strict";
import { test } from "node:test";
import { checkKit, overlap, parseRange } from "./peers.mjs";

const allows = (range, version) => overlap(parseRange(range), parseRange(version));
const router = { name: "React Router", npm: "react-router", peers: { react: ">=19.2.7" } };
const tremor = { name: "Tremor", npm: "@tremor/react", peers: { react: "^18.0.0" } };

test("reads the ranges that npm packages use", () => {
  for (const [range, yes, no] of [
    ["^18.0.0 || ^19.0.0-rc", "19.1.0", "17.0.2"],
    ["16.x || 17.x", "17.0.2", "18.0.0"],
    [">= 16.8 <19", "18.3.1", "19.0.0"],
    ["^0.14.2", "0.14.9", "0.15.0"],
    ["~5.4", "5.4.9", "5.5.0"],
    ["1.2 - 2.3", "2.3.9", "2.4.0"],
  ]) {
    assert.ok(allows(range, yes), `${range} allows ${yes}`);
    assert.ok(!allows(range, no), `${range} refuses ${no}`);
  }
  for (const range of ["*", "", "workspace:^", "latest"]) assert.ok(allows(range, "1.0.0"), range);
});

test("explains what does not install together", () => {
  assert.deepEqual(checkKit([router, tremor]).clashes, ["React Router needs React 19.2.7 or newer, but Tremor needs React 18."]);
  assert.deepEqual(checkKit([router], { project: { react: "^18.2.0" } }).clashes, ["React Router needs React 19.2.7 or newer, but your project has React 18.2."]);
  assert.deepEqual(checkKit([router, { ...tremor, peers: { react: "^18", "react-dom": "^18" } }], { project: { react: "^18.0.0" } }).clashes, [
    "React Router needs React 19.2.7 or newer, but your project has React 18.",
  ]);
  const plugin = { name: "Plugin", npm: "plugin", peers: { eslint: "^8 || ^9" } };
  const eslint = { name: "ESLint", npm: "-D eslint", peers: { eslint: "10.2.0" } };
  assert.deepEqual(checkKit([eslint, plugin]).clashes, ["Plugin needs ESLint 8 to 9, but the kit installs ESLint 10.2."]);
});

test("says when one library asks for a React that many projects do not have", () => {
  const any = { name: "Any", npm: "any", peers: { react: ">=16.8" } };
  assert.deepEqual(checkKit([any, router], { latest: "19.2.7" }), { clashes: [], needs: ["React Router needs React 19.2.7 or newer."] });
  assert.deepEqual(checkKit([any, tremor], { latest: "19.2.7" }).needs, ["Tremor needs React 18."]);
  assert.deepEqual(checkKit([any, { name: "Old catalog", npm: "x" }], { latest: "19.2.7" }), { clashes: [], needs: [] });
});
