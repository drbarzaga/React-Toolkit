// Turns README.md, the single source of truth, into structured data.

const NOT_CATEGORIES = new Set(["Table of Contents", "Contributing", "Contributors", "License"]);
const ENTRY = /^- \*\*\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)\*\*: (\S.*)$/;

export const normalizeUrl = (url) =>
  url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");

/**
 * @param {string} markdown
 * @returns {{ categories: { name: string, resources: { name: string, url: string, description: string }[] }[], errors: string[] }}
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
    if (!current || !/^\s*[-*+]\s/.test(line)) return;

    const entry = line.trimEnd().match(ENTRY);
    if (!entry) {
      errors.push(
        `README.md:${i + 1} wrong format. Expected: - **[Name](https://example.com)**: Short description.\n    Got: ${line}`,
      );
      return;
    }
    const [, name, url, description] = entry;
    const key = normalizeUrl(url);
    if (seen.has(key)) {
      errors.push(`README.md:${i + 1} "${name}" is already listed in ${current.name} (line ${seen.get(key)})`);
      return;
    }
    seen.set(key, i + 1);
    current.resources.push({ name, url, description });
  });

  for (const c of categories) {
    if (c.resources.length === 0) errors.push(`README.md category "${c.name}" has no resources`);
  }
  return { categories, errors };
}
