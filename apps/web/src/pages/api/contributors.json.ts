import type { APIRoute } from 'astro';
import { contributors } from '../../lib/stats';

/** The next build reads it when GitHub does not answer. */
export const GET: APIRoute = async () => Response.json(await contributors());
