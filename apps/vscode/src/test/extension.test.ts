import * as assert from "assert";
import * as vscode from "vscode";
import { ReactToolkitViewProvider } from "../ReactToolkitViewProvider";
import { escapeCatalog, findClashes, installCommand, loadCatalog, loadShared, pickResources, type Category } from "../resources";

suite("ReactToolkit", () => {
  const extension = vscode.extensions.getExtension("drbarzaga.reacttoolkit")!;

  test("bundles a catalog to use when the API is down", async () => {
    const file = vscode.Uri.joinPath(extension.extensionUri, "media", "catalog.json");
    const bytes = await vscode.workspace.fs.readFile(file);
    const catalog: Category[] = JSON.parse(new TextDecoder().decode(bytes));
    assert.ok(catalog.length > 40);
    assert.ok(catalog.every((c) => c.resources.every((r) => r.name && r.url && r.description)));
  });

  test("falls back to the bundled catalog when the API fails", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () => new Response("{}", { status: 500 });
    try {
      const catalog = await loadCatalog(extension.extensionUri);
      assert.ok(catalog.length > 40);
      assert.ok(catalog[0].resources[0].logo?.startsWith("https://"));
    } finally {
      globalThis.fetch = original;
    }
  });

  test("migrates favorites saved with the old numeric ids", async () => {
    let favorites = ["1", "https://nextjs.org/"];
    const context = {
      extensionUri: extension.extensionUri,
      globalState: {
        get: () => favorites,
        update: async (_key: string, value: string[]) => {
          favorites = value;
        },
      },
    } as unknown as vscode.ExtensionContext;
    const original = globalThis.fetch;
    globalThis.fetch = async () => new Response("{}", { status: 500 });
    try {
      await new ReactToolkitViewProvider(context).loadCategories();
    } finally {
      globalThis.fetch = original;
    }
    assert.deepStrictEqual(favorites, ["https://react.dev/", "https://nextjs.org/"]);
  });

  test("bundles the ready-made kits, only with what can be installed", async () => {
    const resource = (url: string, npm?: string) => ({ id: url, name: url, description: "", url, npm });
    const { kits, groupIcons } = await loadShared(extension.extensionUri, [
      { name: "A", icon: "x", resources: [resource("https://nextjs.org/", "next"), resource("https://zod.dev/")] },
    ]);
    assert.ok(kits.length > 0);
    assert.ok(kits.every((k) => k.name && k.resources.length === 1 && k.resources[0].npm === "next"));
    assert.strictEqual(groupIcons["UI &amp; Styling"], "swatch-book");
  });

  test("escapes contributed text before it reaches the webview", () => {
    const [category] = escapeCatalog([
      {
        name: "A & B",
        icon: "x",
        resources: [{ id: "1", name: "<img onerror=x>", description: '"', url: "https://a.dev/?a&b", logo: "/logos/a.svg" }],
      },
    ]);
    assert.strictEqual(category.name, "A &amp; B");
    assert.strictEqual(category.resources[0].name, "&lt;img onerror=x&gt;");
    assert.strictEqual(category.resources[0].description, "&quot;");
    assert.strictEqual(category.resources[0].logo, "https://reacttoolkit.vercel.app/logos/a.svg");
  });

  test("installs what the kit is missing, and never runs contributed text", () => {
    const resource = (id: string, npm?: string) => ({ id, name: id, description: "", url: id, npm });
    const catalog = escapeCatalog([
      {
        name: "A",
        icon: "x",
        resources: [
          resource("https://a.dev/?a&b", "next @emotion/react"),
          resource("https://b.dev/", "-D vitest"),
          resource("https://c.dev/", "pdfjs-dist@3"),
          resource("https://d.dev/", "x; rm -rf ~"),
          resource("https://e.dev/"),
        ],
      },
    ]);
    const kit = pickResources(catalog, ["https://a.dev/?a&b", "https://b.dev/", "https://c.dev/", "https://d.dev/", "https://e.dev/", "gone"]);
    assert.strictEqual(kit.length, 5);
    assert.strictEqual(installCommand(kit, "pnpm", new Set(["next"])), "pnpm add @emotion/react pdfjs-dist@3 && pnpm add -D vitest");
    assert.strictEqual(installCommand(kit, "bun", new Set(["next", "@emotion/react", "pdfjs-dist"])), "bun add -d vitest");
    assert.strictEqual(installCommand(kit, "npm", new Set(["next", "@emotion/react", "pdfjs-dist", "vitest"])), "");
  });

  test("activates and opens", async () => {
    await extension.activate();
    await vscode.commands.executeCommand("react-toolkit.showResources");
    await vscode.commands.executeCommand("react-toolkit.openPanel");
  });

  test("warns about what npm would refuse, unless the project already has it", () => {
    const router = { id: "r", name: "React Router", description: "", url: "r", npm: "react-router", peers: { react: ">=19.2.7" } };
    assert.deepStrictEqual(findClashes([router], {}), []);
    assert.deepStrictEqual(findClashes([router], { react: "^19.2.7" }), []);
    assert.deepStrictEqual(findClashes([router], { react: "^18.0.0" }), ["React Router needs React 19.2.7 or newer, but your project has React 18."]);
    assert.deepStrictEqual(findClashes([router], { react: "^18.0.0", "react-router": "^6.0.0" }), []);
  });
});
