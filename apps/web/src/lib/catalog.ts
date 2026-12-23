// Generated from the root README.md by catalog/build.mjs (see the "catalog" script).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import data from '../catalog.json';
import npm from '../npm.json';
import { mainPackage, packageNames, parseKits } from '../../../../catalog/parse.mjs';

export interface Resource {
  id: string;
  /** Short, stable key, for the links that share a kit */
  key: string;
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
  /** Versions it needs of other packages, and those of its own packages that others may need */
  peers?: Record<string, string>;
}

export interface Category {
  name: string;
  /** The line in italics under its heading */
  intro?: string;
  /** Group in the README's table of contents */
  group: string;
  icon: string;
  resources: Resource[];
}

type Published = { version?: string; peers?: Record<string, string> };
const published = npm as Record<string, Published>;
export const latestReact = published.react?.version;

/** Two libraries clash over a package when both have something to say about it, so its own versions count only if another asks for them */
const askedFor = new Set(Object.values(published).flatMap((p) => Object.keys(p.peers ?? {})));
function peersOf(spec: string): Record<string, string> | undefined {
  const peers: Record<string, string> = {};
  const own = packageNames(spec);
  for (const name of [...own].reverse()) Object.assign(peers, published[name]?.peers);
  for (const [i, spec_] of spec.replace(/^-D /, '').split(' ').entries()) {
    const version = spec_.match(/.@(.*)$/)?.[1] ?? published[own[i]]?.version;
    delete peers[own[i]];
    if (version && askedFor.has(own[i])) peers[own[i]] = version;
  }
  return Object.keys(peers).length ? peers : undefined;
}

export const categories = (data as Category[]).map((c) => ({
  ...c,
  resources: c.resources.map((r) => ({ ...r, peers: r.npm ? peersOf(r.npm) : undefined })),
}));
export const totalResources = categories.reduce((n, c) => n + c.resources.length, 0);

/** The ready-made kits of the README */
export const kits = parseKits(readFileSync(resolve('../../README.md'), 'utf8')).map(({ name, holds, keys }) => ({
  name,
  holds,
  resources: keys.flatMap((key) => categories.flatMap((c) => c.resources).find((r) => r.key === key) ?? []),
}));

export const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const byGroup = new Map<string, Category[]>();
for (const c of categories) byGroup.set(c.group, [...(byGroup.get(c.group) ?? []), c]);
export const groups = [...byGroup]
  .map(([name, categories]) => ({ name, categories }))
  // Categories missing from the table of contents go last
  .sort((a, b) => Number(a.name === 'More') - Number(b.name === 'More'));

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

/** Figures of a resource's main package. Any of them is missing when npm did not answer during the build. */
export interface NpmFigures {
  name: string;
  weekly?: number;
  /** Date of the latest version, as YYYY-MM-DD */
  released?: string;
  license?: string;
  deprecated?: boolean;
}

export function npmFigures(r: Resource): NpmFigures | undefined {
  if (!r.npm) return undefined;
  const name = mainPackage(r.npm);
  return { name, ...(npm as Record<string, Omit<NpmFigures, 'name'>>)[name] };
}
