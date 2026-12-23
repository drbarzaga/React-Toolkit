import type { APIRoute } from 'astro';
import { categories } from '../../lib/catalog';

const SITE = 'https://reacttoolkit.vercel.app';

// Served at /api/resources (see vercel.json). The field names are a contract with
// every published version of the VS Code extension: do not rename them.
export const GET: APIRoute = () =>
  Response.json(
    categories.map((c) => ({
      name: c.name,
      icon: c.icon,
      group: c.group,
      resources_view: c.resources.map((r) => ({
        id: r.id,
        legacy_id: r.legacyId,
        name: r.name,
        description: r.description,
        url: r.url,
        logo_url: new URL(r.logo, SITE).href,
        logo_is_light: r.logoIsLight,
        npm: r.npm,
        peers: r.peers,
        is_new: r.isNew,
      })),
    }))
  );
