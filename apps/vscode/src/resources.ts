import * as vscode from "vscode";

export interface Resource {
  id: string;
  legacyId?: string;
  name: string;
  description: string;
  url: string;
  logo?: string;
  isNew?: boolean;
}

export interface Category {
  name: string;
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
    resources: cat.resources_view.map((r: any) => ({
      id: String(r.id),
      legacyId: r.legacy_id,
      name: r.name,
      description: r.description,
      url: r.url,
      logo: r.logo_url,
      isNew: r.is_new,
    })),
  }));
}

/** Anyone can contribute to the catalog and the webview interpolates it into HTML. */
export function escapeCatalog(categories: Category[]): Category[] {
  return categories.map((c) => ({
    name: escapeHtml(c.name),
    icon: escapeHtml(c.icon),
    resources: c.resources.map((r) => ({
      ...r,
      id: escapeHtml(r.id),
      name: escapeHtml(r.name),
      description: escapeHtml(r.description),
      url: escapeHtml(r.url),
      logo: r.logo && escapeHtml(new URL(r.logo, SITE).href),
    })),
  }));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
