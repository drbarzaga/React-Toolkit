// node catalog/npm-stats.mjs <out.json>   figures from npm for the main package of every resource,
// and the version and peer dependencies of every package a kit can install
import { readFileSync, writeFileSync } from "node:fs";
import { mainPackage, packageNames, parseReadme } from "./parse.mjs";

const LIVE = "https://reacttoolkit.vercel.app/api/npm.json";
const HOUR = 3600_000;
const REUSE_FOR = 12 * HOUR; // local builds do not ask again
const KEEP_FOR = 30 * 24 * HOUR; // what npm does not answer comes from the previous build
const PATIENCE = 60_000;

const out = process.argv[2];
const { categories } = parseReadme(readFileSync(new URL("../README.md", import.meta.url), "utf8"));
const names = [...new Set(categories.flatMap((c) => c.resources.flatMap((r) => (r.npm ? mainPackage(r.npm) : []))))];
// React is not installed by any resource, but the kits need to know its current version
const packagesToRead = [...new Set(["react", ...names, ...categories.flatMap((c) => c.resources.flatMap((r) => (r.npm ? packageNames(r.npm) : [])))])];
const age = (p) => Date.now() - Date.parse(p?.checkedAt ?? 0);
const complete = (p) => Boolean(p?.weekly && p.released);

const request = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(10_000) }).catch(() => null);
const json = async (url) => {
  const res = await request(url);
  return res?.ok ? res.json().catch(() => null) : null;
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let previous = {};
try {
  previous = JSON.parse(readFileSync(out, "utf8"));
} catch {
  previous = (await json(LIVE)) ?? {};
}
if (names.every((n) => complete(previous[n]) && age(previous[n]) < REUSE_FOR) && packagesToRead.every((n) => previous[n]?.version)) {
  writeFileSync(out, JSON.stringify(previous)); // they may come from the live site, with no local file yet
  process.exit(0);
}

const weekly = {};
const DOWNLOADS = "https://api.npmjs.org/downloads/point/last-week/";
const SEARCH = "https://registry.npmjs.org/-/v1/search?size=5&text=";

async function unscoped() {
  const plain = names.filter((n) => !n.startsWith("@"));
  for (let i = 0; i < plain.length; i += 100) {
    const all = await json(DOWNLOADS + plain.slice(i, i + 100).join(","));
    for (const [name, d] of Object.entries(all ?? {})) weekly[name] = d?.downloads;
  }
}

// npm does not take scoped packages in bulk, and refuses more than a dozen quick requests.
// Its search has the same figure and its own limit, so they take turns.
async function scoped() {
  if (!Object.keys(weekly).length) return; // npm is down
  const deadline = Date.now() + PATIENCE;
  const queue = names.filter((n) => n.startsWith("@") && !(previous[n]?.weekly && age(previous[n]) < REUSE_FOR));
  while (queue.length && Date.now() < deadline) {
    const name = queue[0];
    weekly[name] =
      (await json(DOWNLOADS + name))?.downloads ??
      (await json(SEARCH + encodeURIComponent(name)))?.objects?.find((o) => o.package.name === name)?.downloads?.weekly;
    if (weekly[name]) queue.shift();
    else {
      queue.push(queue.shift());
      await wait(2000);
    }
  }
}

const details = {};
async function versions() {
  const queue = [...packagesToRead];
  const next = async () => {
    for (let name; (name = queue.pop()); ) {
      const latest = await json(`https://registry.npmjs.org/${name.replace("/", "%2f")}/latest`);
      if (!latest) continue;
      details[name] = { version: latest.version, peers: latest.peerDependencies };
      if (!names.includes(name)) continue;
      // The full document has the date, but weighs up to 30 MB. The published file carries the same one.
      const file = await request(latest.dist.tarball, { method: "HEAD" });
      const published = file?.ok && file.headers.get("last-modified");
      details[name] = {
        ...details[name],
        ...(published && { released: new Date(published).toISOString().slice(0, 10) }),
        ...(typeof latest.license === "string" && { license: latest.license }),
        ...(latest.deprecated && { deprecated: true }),
      };
    }
  };
  await Promise.all(Array.from({ length: 12 }, next));
}

await Promise.all([unscoped().then(scoped), versions()]);

const packages = {};
for (const name of packagesToRead) {
  const old = age(previous[name]) < KEEP_FOR || !names.includes(name) ? previous[name] : {};
  packages[name] = {
    ...old,
    ...details[name],
    ...(weekly[name] && { weekly: weekly[name], checkedAt: new Date().toISOString() }),
  };
}
writeFileSync(out, JSON.stringify(packages));
const missing = names.filter((n) => !complete(packages[n]));
// npm being down must not block a deploy: the pages leave out what is missing
console.log(`✓ npm figures for ${names.length - missing.length} of ${names.length} packages${missing.length ? `. Incomplete: ${missing.slice(0, 10).join(", ")}${missing.length > 10 ? "…" : ""}` : ""}`);
