# React Toolkit

Monorepo. `README.md` is the only place where resources are defined; never add a second list.

- `catalog/build.mjs [out.json]` validates the README and generates the JSON. `src/catalog.json` (web) and `media/catalog.json` (extension) are generated and gitignored.
- `catalog/icons.json`: Lucide icon per category. The extension only has the icons in `apps/vscode/media/icons.js`.
- `catalog/logos.json`: curated logos in `apps/web/public/logos`. Resources not listed there get an automatic logo.
- `catalog/light-logos.json`: curated logos drawn in white or very light ink. They get a dark tile in both apps.
- Only resources with npm packages can join the kit. They come from an optional `` `npm i package` `` at the end of the README line, `-D` first for dev dependencies. Leave out what is deprecated.
- `catalog/check-npm.mjs` fails CI when a package does not exist on npm.
- The kits in the README are links (`/?kit=key.key`). `shortKey` in `catalog/parse.mjs` makes the keys from the resource URL, so changing a URL breaks its kit; a test catches it. The web offers the same kits when yours is empty: `parseKits` reads them from the link and the image's `alt` (`Name: what it holds`). Their images are in `assets/kits`, the logo strips in `assets/families`.
- `apps/web/src/pages/[category].astro` makes one page per category (`/tables`). Its address comes from the category name, so renaming a category needs a redirect in `vercel.json`. The line in italics under each heading is its introduction.
- `catalog/npm-stats.mjs` asks npm for downloads, last release and license at build time and writes `apps/web/src/npm.json` (gitignored). npm limits requests: what it does not answer comes from the previous build, through `/api/npm.json`. Pages must work with figures missing.
- Category groups come from the table of contents in `README.md`.
- `catalog/legacy-ids.json`: ids of the old database, used only to migrate saved favorites. Do not add entries.
- `/api/resources` is consumed by every published version of the extension. Do not rename its fields (`resources_view`, `logo_url`, `is_new`).
- The extension loads the API and falls back to its bundled catalog. It has no runtime dependencies, and catalog text must go through `escapeCatalog` before reaching the webview.
- `.github/workflows/star-check.yml` uses `pull_request`, not `pull_request_target`, which GitHub blocks by default in public repositories. The job is a required check on `main`; the `skip-star-check` label exempts a PR.

Release the extension: bump `version` in `apps/vscode/package.json`, `npm run package`, then `npx vsce publish --packagePath <file>.vsix`.
