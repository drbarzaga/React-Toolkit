// node catalog/build.mjs              validate README.md
// node catalog/build.mjs <out.json>   validate and write the catalog the apps consume
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeUrl, parseGroups, parseReadme, shortKey } from "./parse.mjs";

const NEW_FOR_DAYS = 14;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const json = (file) => JSON.parse(readFileSync(resolve(ROOT, "catalog", file), "utf8"));
const git = (...args) =>
  execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1 << 26,
    timeout: 60_000,
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

/** A resource is "new" when the README from NEW_FOR_DAYS ago did not list it. */
function newChecker() {
  try {
    if (git("rev-parse", "--is-shallow-repository") === "true") {
      // CI and Vercel clone without history.
      git("fetch", "--quiet", "--unshallow", "https://github.com/drbarzaga/React-Toolkit.git", "main");
    }
    const commit = git("rev-list", "-1", "--first-parent", `--before=${NEW_FOR_DAYS} days ago`, "HEAD");
    // Looser than parseReadme so that fixing an entry's format does not make it "new".
    const old = [...git("show", `${commit}:README.md`).matchAll(/^- \*\*\[([^\]]+)\]\(([^)]+)\)/gm)].map(
      ([, name, url]) => ({ name, url }),
    );
    if (old.length === 0) throw new Error("no previous catalog");
    const urls = new Set(old.map((r) => normalizeUrl(r.url)));
    const names = new Set(old.map((r) => r.name.toLowerCase()));
    return (r) => !urls.has(normalizeUrl(r.url)) && !names.has(r.name.toLowerCase());
  } catch {
    console.warn("catalog: git history unavailable, nothing will be marked as new");
    return () => false;
  }
}

function autoLogo(url) {
  const { hostname, pathname } = new URL(url);
  const owner = pathname.split("/")[1];
  if (hostname === "github.com" && owner) return `https://avatars.githubusercontent.com/${owner}`;
  return `https://icon.horse/icon/${hostname.replace(/^www\./, "")}`;
}

const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
const { categories, errors } = parseReadme(readme);
if (errors.length) {
  console.error(`✗ ${errors.length} problem(s) in README.md\n\n${errors.join("\n")}`);
  process.exit(1);
}
const total = categories.reduce((n, c) => n + c.resources.length, 0);
console.log(`✓ ${total} resources in ${categories.length} categories`);

const out = process.argv[2];
if (out) {
  const icons = json("icons.json");
  const byUrl = (file) => new Map(Object.entries(json(file)).map(([url, v]) => [normalizeUrl(url), v]));
  const logos = byUrl("logos.json");
  const legacyIds = byUrl("legacy-ids.json");
  const moved = byUrl("moved.json");
  const isNew = newChecker();
  const groups = parseGroups(readme);
  const lightLogos = new Set(json("light-logos.json"));

  const catalog = categories.map((c) => ({
    name: c.name,
    intro: c.intro,
    group: groups.get(c.name) ?? "More",
    icon: icons[c.name] ?? "package",
    resources: c.resources.map((r) => {
      const key = normalizeUrl(r.url);
      const logo = logos.get(key);
      // Its address before it moved: shared links keep its key, and the apps update the saved kits that have it
      const before = moved.get(key);
      return {
        id: r.url,
        key: shortKey(before ?? r.url),
        legacyId: before ?? legacyIds.get(key),
        ...r,
        logo: logo ? `/logos/${logo}` : autoLogo(r.url),
        logoIsLight: lightLogos.has(logo),
        isNew: isNew({ ...r, url: before ?? r.url }),
      };
    }),
  }));
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, JSON.stringify(catalog));
}
