// node catalog/build-extension.mjs <media folder>   what the extension shares with the website, besides the catalog
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseKits, parseReadme, shortKey } from "./parse.mjs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const media = process.argv[2];

// Its webview takes plain scripts
writeFileSync(join(media, "keyboard.js"), `// Generated from catalog/keyboard.mjs\n${read("./keyboard.mjs").replace(/^export /gm, "")}`);

// The extension itself asks for this one
writeFileSync(join(media, "peers.js"), `// Generated from catalog/peers.mjs\n${read("./peers.mjs").replace(/^export /gm, "")}\nmodule.exports = { checkKit };\n`);

const readme = read("../README.md");
// Same as build.mjs: a resource that moved keeps the key of its first address
const moved = JSON.parse(read("./moved.json"));
const urls = new Map(parseReadme(readme).categories.flatMap((c) => c.resources.map((r) => [shortKey(moved[r.url] ?? r.url), r.url])));
const kits = parseKits(readme).map(({ name, holds, keys }) => ({ name, holds, ids: keys.map((key) => urls.get(key)) }));
writeFileSync(join(media, "shared.json"), JSON.stringify({ kits, groupIcons: JSON.parse(read("./group-icons.json")) }));
