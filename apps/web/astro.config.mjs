// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // The catalog lived at /resources before it became the home page
  redirects: { '/resources': '/' },
  vite: {
    plugins: [tailwindcss()]
  }
});