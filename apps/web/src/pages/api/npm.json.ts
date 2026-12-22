import type { APIRoute } from 'astro';
import npm from '../../npm.json';

// The next build reads this for the packages npm does not answer (catalog/npm-stats.mjs)
export const GET: APIRoute = () => Response.json(npm);
