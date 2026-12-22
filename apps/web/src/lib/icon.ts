import * as lucide from 'lucide';

type Node = [tag: string, attrs: Record<string, string>];

/** Inline SVG of a Lucide icon, by its kebab-case name. */
export function icon(name: string, size = 16): string {
  const key = name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  const nodes = ((lucide as any)[key] ?? (lucide as any).Package) as Node[];
  const inner = nodes
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
