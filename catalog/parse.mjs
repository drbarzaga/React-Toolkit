// Turns README.md, the single source of truth, into structured data.

const NOT_CATEGORIES = new Set(["Table of Contents", "Contributing", "Contributors", "License"]);
const ENTRY = /^- \*\*\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)\*\*: (\S.*)$/;
const INSTALL = /\s+`npm i(?:nstall)? ([^`]*)`$/;

export const normalizeUrl = (url) =>
  url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");

/**
 * @param {string} markdown
 * @returns {{ categories: { name: string, intro?: string, resources: { name: string, url: string, description: string, npm?: string }[] }[], errors: string[] }}
 */
export function parseReadme(markdown) {
  const categories = [];
  const errors = [];
  let current = null;
  let seen = new Map();

  markdown.split(/\r?\n/).forEach((line, i) => {
    const heading = line.match(/^## (.+?)\s*$/);
    if (heading) {
      current = NOT_CATEGORIES.has(heading[1]) ? null : { name: heading[1], resources: [] };
      seen = new Map();
      if (current) {
        if (categories.some((c) => c.name === current.name)) {
          errors.push(`README.md:${i + 1} category "${current.name}" already exists`);
        }
        categories.push(current);
      }
      return;
    }
    const intro = line.match(/^\*([^*].*)\*\s*$/);
    if (current && intro) current.intro ??= intro[1];
    if (!current || !/^\s*[-*+]\s/.test(line)) return;

    const entry = line.trimEnd().match(ENTRY);
    if (!entry) {
      errors.push(
        `README.md:${i + 1} wrong format. Expected: - **[Name](https://example.com)**: Short description.\n    Got: ${line}`,
      );
      return;
    }
    const [, name, url, text] = entry;
    const npm = text.match(INSTALL)?.[1];
    const description = text.replace(INSTALL, "");
    if (npm !== undefined && !isNpmSpec(npm)) {
      errors.push(`README.md:${i + 1} "${npm}" is not a list of npm packages. Expected: \`npm i package\` or \`npm i -D package\``);
      return;
    }
    const key = normalizeUrl(url);
    if (seen.has(key)) {
      errors.push(`README.md:${i + 1} "${name}" is already listed in ${current.name} (line ${seen.get(key)})`);
      return;
    }
    seen.set(key, i + 1);
    current.resources.push({ name, url, description, ...(npm && { npm }) });
  });

  for (const c of categories) {
    if (c.resources.length === 0) errors.push(`README.md category "${c.name}" has no resources`);
  }
  return { categories, errors };
}

/**
 * Groups of the README's table of contents ("**Foundation**" followed by its links).
 * @param {string} markdown
 * @returns {Map<string, string>} category name -> group name, in the order of the table
 */
export function parseGroups(markdown) {
  const toc = markdown.split(/^## /m).find((section) => section.startsWith("Table of Contents")) ?? "";
  const groups = new Map();
  let group = "";
  for (const line of toc.split(/\r?\n/)) {
    const heading = line.match(/^\*\*(.+)\*\*\s*$/);
    const link = line.match(/^- \[(.+)\]\(#[^)]*\)\s*$/);
    if (heading) group = heading[1];
    else if (link && group) groups.set(link[1], group);
  }
  return groups;
}

/**
 * The ready-made kits: images that link to /?kit=, with "Name: what it holds" as their text.
 * @param {string} markdown
 * @returns {{ name: string, holds: string, keys: string[] }[]}
 */
export const parseKits = (markdown) =>
  [...markdown.matchAll(/\?kit=([\w.]+)"><img [^>]*alt="([^":]+): ([^"]+)"/g)].map(([, keys, name, holds]) => ({ name, holds, keys: keys.split(".") }));

/** "react-dnd react-dnd-html5-backend", or "-D vitest" for a dev dependency. Ends up in a terminal, so nothing else passes. */
export const isNpmSpec = (spec) =>
  spec
    .replace(/^-D /, "")
    .split(" ")
    .every((name) => /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@\d[\w.-]*)?$/i.test(name));

/** The package that stands for a resource: the first one it installs. */
export const mainPackage = (spec) => spec.replace(/^-D /, "").split(" ")[0].replace(/(.)@.*$/, "$1");

/** Every package that a resource installs, without the version it may pin. */
export const packageNames = (spec) => spec.replace(/^-D /, "").split(" ").map((name) => name.replace(/(.)@.*$/, "$1"));

/** Short, stable key of a resource, for the links that share a kit (/?kit=key.key). Changing it breaks shared links. */
export const shortKey = (url) => {
  let hash = 0x811c9dc5;
  for (const char of url) hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193) >>> 0;
  return hash.toString(36);
};
