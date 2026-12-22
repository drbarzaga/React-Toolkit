import * as vscode from "vscode";

export interface Resource {
  id: string;
  legacyId?: string;
  name: string;
  description: string;
  url: string;
  logo?: string;
  /** Drawn in light ink: needs a dark tile */
  logoIsLight?: boolean;
  /** npm packages, starting with "-D " for dev dependencies */
  npm?: string;
  isNew?: boolean;
}

export interface Category {
  name: string;
  /** Group in the README's table of contents. Missing until the website serves it */
  group?: string;
  resources: Resource[];
  /** Lucide icon name, must exist in media/icons.js */
  icon: string;
}

const SITE = "https://reacttoolkit.vercel.app";

/** Latest catalog from the website, or the copy bundled at build time when that fails. */
export async function loadCatalog(extensionUri: vscode.Uri): Promise<Category[]> {
  try {
    return escapeCatalog(await fetchCatalog());
  } catch (e) {
    console.warn("[ReactToolkit] Using the bundled catalog:", e);
    const file = vscode.Uri.joinPath(extensionUri, "media", "catalog.json");
    const bytes = await vscode.workspace.fs.readFile(file);
    return escapeCatalog(JSON.parse(new TextDecoder().decode(bytes)));
  }
}

async function fetchCatalog(): Promise<Category[]> {
  const res = await fetch(`${SITE}/api/resources`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`API responded ${res.status}`);
  }
  const data = (await res.json()) as any[];
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("API returned an empty catalog");
  }
  return data.map((cat) => ({
    name: cat.name,
    icon: cat.icon,
    group: cat.group,
    resources: cat.resources_view.map((r: any) => ({
      id: String(r.id),
      legacyId: r.legacy_id,
      name: r.name,
      description: r.description,
      url: r.url,
      logo: r.logo_url,
      logoIsLight: r.logo_is_light,
      npm: r.npm,
      isNew: r.is_new,
    })),
  }));
}

/** Anyone can contribute to the catalog and the webview interpolates it into HTML. */
export function escapeCatalog(categories: Category[]): Category[] {
  return categories.map((c) => ({
    name: escapeHtml(c.name),
    icon: escapeHtml(c.icon),
    group: c.group && escapeHtml(c.group),
    resources: c.resources.map((r) => ({
      ...r,
      id: escapeHtml(r.id),
      name: escapeHtml(r.name),
      description: escapeHtml(r.description),
      url: escapeHtml(r.url),
      npm: r.npm && isNpmSpec(r.npm) ? r.npm : undefined,
      logo: r.logo && escapeHtml(new URL(r.logo, SITE).href),
    })),
  }));
}

/** The spec ends up in a terminal: only package names pass. Same rule as catalog/parse.mjs */
function isNpmSpec(spec: string): boolean {
  return spec
    .replace(/^-D /, "")
    .split(" ")
    .every((name) => /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@\d[\w.-]*)?$/i.test(name));
}

const unescapeHtml = (value: string) =>
  value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** Resources of an escaped catalog with these ids, as plain text. */
export function pickResources(categories: Category[], ids: string[]): Resource[] {
  const all = categories.flatMap((c) => c.resources);
  return ids.flatMap((id) => {
    const r = all.find((x) => unescapeHtml(x.id) === id);
    return r ? [{ ...r, id, name: unescapeHtml(r.name), description: unescapeHtml(r.description), url: unescapeHtml(r.url) }] : [];
  });
}

const MANAGERS = {
  npm: ["npm install", "-D"],
  pnpm: ["pnpm add", "-D"],
  yarn: ["yarn add", "-D"],
  bun: ["bun add", "-d"],
} as const;
export type PackageManager = keyof typeof MANAGERS;

/** Command that installs what is missing, or "" when there is nothing to install. */
export function installCommand(resources: Resource[], manager: PackageManager, installed: Set<string>, separator = " && "): string {
  const main = new Set<string>();
  const dev = new Set<string>();
  for (const { npm } of resources) {
    const names = npm?.split(" ") ?? [];
    const target = names[0] === "-D" ? dev : main;
    names
      .filter((n) => n !== "-D" && !installed.has(n.replace(/(.)@.*$/, "$1")))
      .forEach((n) => target.add(n));
  }
  main.forEach((n) => dev.delete(n));
  const [add, flag] = MANAGERS[manager];
  return [main.size && `${add} ${[...main].join(" ")}`, dev.size && `${add} ${flag} ${[...dev].join(" ")}`]
    .filter(Boolean)
    .join(separator);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
