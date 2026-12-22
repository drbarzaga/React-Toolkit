# Contributing to React Toolkit

## Add a resource

1. **[Star the repository](https://github.com/drbarzaga/React-Toolkit)** ⭐. PRs have a check for it.
2. **[Edit README.md on GitHub](https://github.com/drbarzaga/React-Toolkit/edit/main/README.md)**. GitHub creates the fork for you.
3. Add one line at the end of the right section:

   ```md
   - **[Name](https://example.com)**: Short description.
   ```

   If it installs from npm, end the line with the command, so people can add it to their kit:

   ```md
   - **[Name](https://example.com)**: Short description. `npm i package`
   ```

   Use `npm i -D package` for development tools. Leave it out for sites, courses or components you copy by hand.

4. Open the pull request.

That is all. `README.md` is the single source of truth: once your PR is merged, the [website](https://reacttoolkit.vercel.app/resources) and the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=drbarzaga.reacttoolkit) show your resource. The logo comes from the site's icon, or from the owner's avatar for GitHub links, and the "New" badge lasts 14 days.

**Rules:** it must be useful for React projects, have a public `http(s)` URL, include a description, and not be in that section already. CI checks the format and that the package exists on npm, and tells you the line if something is off.

**New category:** add a `## Category` section with at least one resource, and link it in the table of contents. To give it an icon, add a [Lucide](https://lucide.dev/icons) name to `catalog/icons.json`.

Prefer not to open a PR? [Suggest it in an issue](https://github.com/drbarzaga/React-Toolkit/issues/new?template=add-resource.yml).

## Work on the code

| Path | What it is |
| --- | --- |
| `README.md` | The catalog |
| `catalog/` | Parses the README into the JSON both apps use |
| `apps/web` | Website and `/api/resources` (Astro, Vercel) |
| `apps/vscode` | VS Code extension |

```bash
node catalog/build.mjs                               # validate the README
node --test catalog/*.test.mjs                       # parser tests
cd apps/web && bun install && bun run dev            # website
cd apps/vscode && npm install && npm run catalog     # extension, then press F5 in VS Code
```
