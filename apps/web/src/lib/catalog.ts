// Generated from the root README.md by catalog/build.mjs (see the "catalog" script).
import data from '../catalog.json';

export interface Resource {
  id: string;
  legacyId?: string;
  name: string;
  url: string;
  description: string;
  logo: string;
  /** Drawn in light ink: needs a dark tile */
  logoIsLight: boolean;
  /** npm packages, starting with "-D " for dev dependencies */
  npm?: string;
  isNew: boolean;
}

export interface Category {
  name: string;
  /** Group in the README's table of contents */
  group: string;
  icon: string;
  resources: Resource[];
}

export const categories = data as Category[];
export const totalResources = categories.reduce((n, c) => n + c.resources.length, 0);

export const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const byGroup = new Map<string, Category[]>();
for (const c of categories) byGroup.set(c.group, [...(byGroup.get(c.group) ?? []), c]);
export const groups = [...byGroup]
  .map(([name, categories]) => ({ name, categories }))
  // Categories missing from the table of contents go last
  .sort((a, b) => Number(a.name === 'More') - Number(b.name === 'More'));

/** Short, stable key of a resource, for the links that share a kit */
export const shortKey = (id: string) => {
  let hash = 0x811c9dc5;
  for (const char of id) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  return hash.toString(36);
};

/** The first self-hosted logos of every category, so a wall of them never waits on another server */
export function wallLogos(count: number): Resource[] {
  const seen = new Set<string>();
  const own = categories.map((c) =>
    c.resources.filter((r) => {
      if (!r.logo.startsWith('/logos/') || r.logo.startsWith('/logos/official/') || seen.has(r.logo)) return false;
      return seen.add(r.logo);
    }),
  );
  return [0, 1, 2].flatMap((n) => own.flatMap((list) => list[n] ?? [])).slice(0, count);
}
