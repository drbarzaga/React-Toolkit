// Generated from the root README.md by catalog/build.mjs (see the "catalog" script).
import data from '../catalog.json';

export interface Resource {
  id: string;
  legacyId?: string;
  name: string;
  url: string;
  description: string;
  logo: string;
  isNew: boolean;
}

export interface Category {
  name: string;
  icon: string;
  resources: Resource[];
}

export const categories = data as Category[];
export const totalResources = categories.reduce((n, c) => n + c.resources.length, 0);
export const totalCategories = categories.length;

const roundDown = (n: number, step: number) => `${Math.floor(n / step) * step}+`;
export const resourcesLabel = roundDown(totalResources, 10);
export const categoriesLabel = roundDown(totalCategories, 5);
