import type { APIRoute } from 'astro';
import { categories, slug } from '../lib/catalog';

const SITE = 'https://reacttoolkit.vercel.app';

export const GET: APIRoute = () => {
  const urls = ['/', ...categories.map((c) => `/${slug(c.name)}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${SITE}${url}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
