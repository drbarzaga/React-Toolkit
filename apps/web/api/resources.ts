import type { VercelRequest, VercelResponse } from '@vercel/node';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_KEY!;

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  try {
    const upstream = await fetch(
      `${SUPABASE_URL}/rest/v1/categories?select=*,resources_view(*)&order=order_index`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
      }
    );

    if (!upstream.ok) {
      return res.status(502).json({ error: `Supabase responded ${upstream.status}` });
    }

    const data = await upstream.json();

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch resources' });
  }
}
