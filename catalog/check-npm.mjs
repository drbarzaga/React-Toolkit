// node catalog/check-npm.mjs   every package of the catalog exists on npm (CI)
import { readFileSync } from "node:fs";
import { parseReadme } from "./parse.mjs";

const { categories } = parseReadme(readFileSync(new URL("../README.md", import.meta.url), "utf8"));
const specs = categories.flatMap((c) => c.resources.flatMap((r) => r.npm ?? []));
const names = [...new Set(specs.flatMap((s) => s.replace(/^-D /, "").split(" ")).map((n) => n.replace(/(.)@.*$/, "$1")))];
const total = names.length;

async function check(name) {
  try {
    const res = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2f")}/latest`, { signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) {
      console.log(`::error::"${name}" does not exist on npm`);
      process.exitCode = 1;
    } else if (!res.ok) {
      console.log(`::warning::"${name}" could not be checked (npm answered ${res.status})`);
    } else {
      const { deprecated } = await res.json();
      if (deprecated) console.log(`::warning::"${name}" is deprecated: ${String(deprecated).split("\n")[0]}`);
    }
  } catch (e) {
    // npm being down must not block a contribution
    console.log(`::warning::"${name}" could not be checked (${e.message})`);
  }
}
await Promise.all(Array.from({ length: 12 }, async () => { while (names.length) await check(names.pop()); }));
console.log(`${total} packages checked`);
