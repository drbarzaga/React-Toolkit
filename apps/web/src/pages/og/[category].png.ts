import type { APIRoute, GetStaticPaths } from 'astro';
import { card } from '../../lib/card';
import { categories, groups, slug, wallLogos, type Category } from '../../lib/catalog';

export const getStaticPaths = (() =>
  categories.map((category) => ({ params: { category: slug(category.name) }, props: { category } }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ category: Category }> = ({ props: { category } }) => {
  // Its own logos first, then its group's, then any, until the wall is full
  const group = groups.find((g) => g.name === category.group)?.categories ?? [];
  const logos = new Map([...[category, ...group].flatMap((c) => c.resources), ...wallLogos(36)].map((r) => [r.logo, r]));
  return card(category.name, category.intro ?? '', [...logos.values()]);
};
