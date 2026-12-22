import type { APIRoute } from 'astro';
import { card } from '../lib/card';
import { wallLogos } from '../lib/catalog';

export const GET: APIRoute = () =>
  card('Find the right React library', 'Hand-picked tools. Build your kit and install it with one command.', wallLogos(36));
