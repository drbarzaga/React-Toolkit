# React Toolkit

Monorepo. `README.md` is the only place where resources are defined; never add a second list.

- `catalog/build.mjs [out.json]` validates the README and generates the JSON. `src/catalog.json` (web) and `media/catalog.json` (extension) are generated and gitignored.
- `catalog/icons.json`: Lucide icon per category. The extension only has the icons in `apps/vscode/media/icons.js`.
- `catalog/logos.json`: curated logos in `apps/web/public/logos`. Resources not listed there get an automatic logo.
- `catalog/legacy-ids.json`: ids of the old database, used only to migrate saved favorites. Do not add entries.
- `/api/resources` is consumed by every published version of the extension. Do not rename its fields (`resources_view`, `logo_url`, `is_new`).
- The extension loads the API and falls back to its bundled catalog. It has no runtime dependencies, and catalog text must go through `escapeCatalog` before reaching the webview.
- `.github/workflows/star-check.yml` runs with a write token on fork PRs: never check out PR code there.

Release the extension: bump `version` in `apps/vscode/package.json`, `npm run package`, then `npx vsce publish --packagePath <file>.vsix`.
