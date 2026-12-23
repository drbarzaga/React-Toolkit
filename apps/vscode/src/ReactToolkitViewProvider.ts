import * as vscode from "vscode";
import { findClashes, installCommand, loadCatalog, loadShared, pickResources, unescapeHtml, type Category, type Kit, type PackageManager, type Resource } from "./resources";

const MARK = `<svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v1c0 1 2 1 2 2S3 6 3 7s2 1 2 2-2 1-2 2 2 1 2 2"/><path d="M18 6h.01"/><path d="M6 18h.01"/><path d="M20.83 8.83a4 4 0 0 0-5.66-5.66l-12 12a4 4 0 1 0 5.66 5.66Z"/><path d="M18 11.66V22a4 4 0 0 0 4-4V6"/></svg>`;
const GITHUB = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`;
const CLASH = `<div class="clash" id="clash" role="status" hidden><i data-lucide="triangle-alert"></i><div><p>This kit may not install</p><ul></ul></div></div>`;

export class ReactToolkitViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "react-toolkit";
  private static readonly STATE_KEY = "react-toolkit.expandedCategories";
  private static readonly STATE_KEY_FAVORITES = "react-toolkit.favorites";
  private static readonly STATE_KEY_SEEN_VERSION =
    "react-toolkit.seenNewVersion";

  private _view?: vscode.WebviewView;
  private _panel?: vscode.WebviewPanel;
  private _statusBarItem?: vscode.StatusBarItem;
  private _categories: Category[] = [];
  private _kits: Kit[] = [];
  private _groupIcons: Record<string, string> = {};

  constructor(private readonly _context: vscode.ExtensionContext) {}

  private get _version(): string {
    return this._context.extension.packageJSON.version;
  }

  public async loadCategories(): Promise<void> {
    this._categories = await loadCatalog(this._extensionUri);
    ({ kits: this._kits, groupIcons: this._groupIcons } = await loadShared(this._extensionUri, this._categories));
    await this._migrateFavorites();
  }

  /** Favorites saved before 1.8.0 used the numeric ids of the old database. */
  private async _migrateFavorites(): Promise<void> {
    const key = ReactToolkitViewProvider.STATE_KEY_FAVORITES;
    const saved = this._context.globalState.get<string[]>(key, []);
    const urlByLegacyId = new Map(
      this._categories
        .flatMap((c) => c.resources)
        .filter((r) => r.legacyId)
        .map((r) => [r.legacyId, r.url.replace(/&amp;/g, "&")]),
    );
    const migrated = [...new Set(saved.map((id) => urlByLegacyId.get(id) ?? id))];
    if (migrated.some((id, i) => id !== saved[i])) {
      await this._context.globalState.update(key, migrated);
    }
  }

  public initStatusBar(): void {
    const seenVersion = this._context.globalState.get<string>(
      ReactToolkitViewProvider.STATE_KEY_SEEN_VERSION,
      "",
    );
    if (seenVersion === this._version) {
      return;
    }

    const newCatCount = this._categories.filter((cat) =>
      cat.resources.some((r) => r.isNew),
    ).length;
    if (newCatCount === 0) {
      return;
    }

    this._statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Left,
      0,
    );
    this._statusBarItem.text = `$(sparkles) ${newCatCount} new in React Toolkit`;
    this._statusBarItem.tooltip = `${newCatCount} categories updated in v${this._version} — Click to open`;
    this._statusBarItem.command =
      "workbench.view.extension.react-toolkit-sidebar";
    this._statusBarItem.show();
    this._context.subscriptions.push(this._statusBarItem);
  }

  private get _kitResources(): Resource[] {
    return pickResources(
      this._categories,
      this._context.globalState.get<string[]>(ReactToolkitViewProvider.STATE_KEY_FAVORITES, []),
    );
  }

  /** Types the install command in a terminal of the project. The user reviews it and presses Enter. */
  private async _installKit(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (folders.length === 0) {
      vscode.window.showWarningMessage("Open your project folder first, then install your kit.");
      return;
    }
    const folder = folders.length === 1 ? folders[0] : await vscode.window.showWorkspaceFolderPick();
    if (!folder) {
      return;
    }

    const project = await this._dependencies(folder);
    if (!project) {
      vscode.window.showWarningMessage(`${folder.name} has no readable package.json. Create your project first, then install your kit.`);
      return;
    }

    const kit = this._kitResources;
    const clashes = findClashes(kit, project);
    if (clashes.length > 0) {
      const answer = await vscode.window.showWarningMessage(
        "Your kit may not install in this project",
        { modal: true, detail: clashes.join("\n") },
        "Continue Anyway",
      );
      if (!answer) {
        return;
      }
    }
    const command = installCommand(
      kit,
      await this._packageManager(folder),
      new Set(Object.keys(project)),
      process.platform === "win32" ? "; " : " && ", // Windows PowerShell has no &&
    );
    if (!command) {
      vscode.window.showInformationMessage("Every npm package in your kit is already in package.json.");
    } else {
      const terminal = vscode.window.createTerminal({ name: "React Toolkit", cwd: folder.uri });
      terminal.show();
      terminal.sendText(command, false);
    }

    const links = kit.filter((r) => !r.npm);
    if (links.length > 0) {
      const names = links.slice(0, 3).map((r) => r.name).join(", ") + (links.length > 3 ? ` and ${links.length - 3} more` : "");
      const open = links.length === 1 ? "Open Site" : "Choose Site";
      const answer = await vscode.window.showInformationMessage(`Not installed from npm, set up from their own site: ${names}.`, open);
      if (answer === open) {
        const url =
          links.length === 1
            ? links[0].url
            : (await vscode.window.showQuickPick(links.map((r) => ({ label: r.name, detail: r.description, url: r.url }))))?.url;
        if (url) {
          vscode.env.openExternal(vscode.Uri.parse(url));
        }
      }
    }
  }

  /** Dependencies in the package.json of a project, with their versions. */
  private async _dependencies(folder: vscode.WorkspaceFolder): Promise<Record<string, string> | undefined> {
    try {
      const bytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(folder.uri, "package.json"));
      const manifest = JSON.parse(new TextDecoder().decode(bytes));
      return { ...manifest.devDependencies, ...manifest.dependencies };
    } catch {
      return undefined;
    }
  }

  /** Shows the kit in the sidebar and the panel, and then what does not install together. */
  private async _showFavorites(): Promise<void> {
    const favorites = this._context.globalState.get<string[]>(ReactToolkitViewProvider.STATE_KEY_FAVORITES, []);
    const post = (message: object) => {
      this._view?.webview.postMessage(message);
      this._panel?.webview.postMessage(message);
    };
    post({ command: "setFavorites", favorites });
    // With several folders open, the one to install in is not known yet
    const folders = vscode.workspace.workspaceFolders ?? [];
    const project = folders.length === 1 ? await this._dependencies(folders[0]) : undefined;
    post({ command: "setClashes", clashes: findClashes(this._kitResources, project ?? {}) });
  }

  private async _packageManager(folder: vscode.WorkspaceFolder): Promise<PackageManager> {
    const lockfiles: [string, PackageManager][] = [
      ["pnpm-lock.yaml", "pnpm"],
      ["yarn.lock", "yarn"],
      ["bun.lock", "bun"],
      ["bun.lockb", "bun"],
    ];
    for (const [file, manager] of lockfiles) {
      try {
        await vscode.workspace.fs.stat(vscode.Uri.joinPath(folder.uri, file));
        return manager;
      } catch {}
    }
    return "npm";
  }

  /** Adds a ready-made kit to the one of the user. The last one added shows first, so it goes in backwards. */
  private async _addKit(index: number): Promise<void> {
    const key = ReactToolkitViewProvider.STATE_KEY_FAVORITES;
    const saved = this._context.globalState.get<string[]>(key, []);
    const kit = this._kits[index]?.resources.map((r) => unescapeHtml(r.id)) ?? [];
    const favorites = [...new Set([...saved, ...kit.reverse()])];
    await this._context.globalState.update(key, favorites);
    await this._showFavorites();
  }

  private async _copyKit(): Promise<void> {
    const items = this._kitResources.map(
      (r) => `- ${r.name}${r.npm ? ` (npm: ${r.npm.replace("-D ", "")})` : ""}: ${r.description} ${r.url}`,
    );
    await vscode.env.clipboard.writeText(`Use these tools in my React project:\n\n${items.join("\n")}\n`);
    vscode.window.setStatusBarMessage("Kit copied. Paste it in your AI assistant.", 4000);
  }

  private _clearStatusBar(): void {
    this._statusBarItem?.hide();
    this._statusBarItem?.dispose();
    this._statusBarItem = undefined;
  }

  private get _extensionUri() {
    return this._context.extensionUri;
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ) {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri],
    };

    // Show loading state immediately
    webviewView.webview.html = this._getLoadingHtml();

    this.loadCategories()
      .then(() => {
        webviewView.webview.html = this.getWebviewContent(webviewView.webview);
      })
      .catch(() => {
        webviewView.webview.html = this._getErrorHtml();
      });

    // Show badge if there are new resources the user hasn't seen yet
    const seenVersion = this._context.globalState.get<string>(
      ReactToolkitViewProvider.STATE_KEY_SEEN_VERSION,
      "",
    );
    if (seenVersion !== this._version) {
      const newCatCount = this._categories.filter((cat) =>
        cat.resources.some((r) => r.isNew),
      ).length;
      if (newCatCount > 0) {
        try {
          (webviewView as any).badge = {
            value: newCatCount,
            tooltip: `${newCatCount} categories updated in v${this._version}`,
          };
        } catch {}
      }
    }

    webviewView.webview.onDidReceiveMessage(async (message) => {
      switch (message.command) {
        case "getState": {
          const expandedCategories = this._context.globalState.get<string[]>(
            ReactToolkitViewProvider.STATE_KEY,
            [],
          );
          webviewView.webview.postMessage({
            command: "setState",
            expandedCategories,
          });
          break;
        }
        case "saveState": {
          await this._context.globalState.update(
            ReactToolkitViewProvider.STATE_KEY,
            message.expandedCategories,
          );
          break;
        }
        case "openExternalLink": {
          vscode.env.openExternal(vscode.Uri.parse(message.url));
          break;
        }
        case "installKit": {
          await this._installKit();
          break;
        }
        case "copyKit": {
          await this._copyKit();
          break;
        }
        case "getFavorites": {
          await this._showFavorites();
          break;
        }
        case "dismissNew": {
          await this._context.globalState.update(
            ReactToolkitViewProvider.STATE_KEY_SEEN_VERSION,
            this._version,
          );
          try {
            if (this._view) {(this._view as any).badge = undefined;}
          } catch {}
          this._clearStatusBar();
          break;
        }
        case "addKit": {
          await this._addKit(message.index);
          break;
        }
        case "toggleFavorite": {
          const favorites = this._context.globalState.get<string[]>(
            ReactToolkitViewProvider.STATE_KEY_FAVORITES,
            [],
          );
          const id = (message.id ?? message.url) as string;
          const idx = favorites.indexOf(id);
          if (idx >= 0) {
            favorites.splice(idx, 1);
          } else {
            favorites.push(id);
          }
          await this._context.globalState.update(
            ReactToolkitViewProvider.STATE_KEY_FAVORITES,
            favorites,
          );
          await this._showFavorites();
          break;
        }
        case "openPanel": {
          this.openAsPanel();
          break;
        }
      }
    });
  }

  public openAsPanel(): void {
    if (this._panel) {
      this._panel.reveal();
      return;
    }

    this._panel = vscode.window.createWebviewPanel(
      "react-toolkit-panel",
      "React Toolkit",
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [this._extensionUri],
        retainContextWhenHidden: true,
      },
    );

    this._panel.iconPath = vscode.Uri.joinPath(
      this._extensionUri,
      "media",
      "icon.png",
    );
    this._panel.webview.html = this.getPanelWebviewContent(this._panel.webview);

    // Collapse the sidebar when popping out
    vscode.commands.executeCommand("workbench.action.closeSidebar");

    this._panel.webview.onDidReceiveMessage(async (message) => {
      switch (message.command) {
        case "getState": {
          const expandedCategories = this._context.globalState.get<string[]>(
            ReactToolkitViewProvider.STATE_KEY,
            [],
          );
          this._panel?.webview.postMessage({
            command: "setState",
            expandedCategories,
          });
          break;
        }
        case "saveState": {
          await this._context.globalState.update(
            ReactToolkitViewProvider.STATE_KEY,
            message.expandedCategories,
          );
          break;
        }
        case "openExternalLink": {
          vscode.env.openExternal(vscode.Uri.parse(message.url));
          break;
        }
        case "installKit": {
          await this._installKit();
          break;
        }
        case "copyKit": {
          await this._copyKit();
          break;
        }
        case "getFavorites": {
          await this._showFavorites();
          break;
        }
        case "addKit": {
          await this._addKit(message.index);
          break;
        }
        case "toggleFavorite": {
          const favorites = this._context.globalState.get<string[]>(
            ReactToolkitViewProvider.STATE_KEY_FAVORITES,
            [],
          );
          const id = (message.id ?? message.url) as string;
          const idx = favorites.indexOf(id);
          if (idx >= 0) {
            favorites.splice(idx, 1);
          } else {
            favorites.push(id);
          }
          await this._context.globalState.update(
            ReactToolkitViewProvider.STATE_KEY_FAVORITES,
            favorites,
          );
          await this._showFavorites();
          break;
        }
        case "dismissNew": {
          await this._context.globalState.update(
            ReactToolkitViewProvider.STATE_KEY_SEEN_VERSION,
            this._version,
          );
          try {
            if (this._view) {(this._view as any).badge = undefined;}
          } catch {}
          this._clearStatusBar();
          break;
        }
        case "collapsePanel": {
          this._panel?.dispose();
          vscode.commands.executeCommand(
            "workbench.view.extension.react-toolkit-sidebar",
          );
          break;
        }
      }
    });

    this._panel.onDidDispose(() => {
      this._panel = undefined;
    });
  }

  public getPanelWebviewContent(webview: vscode.Webview): string {
    const total = this._totalResources;
    const newCount = this._newResources.length;
    const navItem = (view: string, icon: string, label: string, count: number | string, attributes = "") =>
      `<button class="nav-item" data-view="${view}" aria-pressed="false"${attributes}>${icon && `<i data-lucide="${icon}"></i>`}<span>${label}</span><span class="num">${count}</span></button>`;

    return this._page(
      webview,
      "panel",
      `<nav class="nav" aria-label="Categories">
        <p class="brand">${MARK}React Toolkit</p>
        ${navItem("all", "layout-grid", "All resources", total)}
        ${newCount > 0 ? navItem("new", "sparkles", "New", newCount) : ""}
        <div class="nav-groups">
        ${this._groups
          .map(
            (g) => `<div class="nav-group">
          ${g.name ? navItem(`group:${g.name}`, this._groupIcons[g.name] ?? "package", g.name, g.total, ' aria-expanded="false"') : ""}
          <div class="subs"><div>${g.categories.map((c) => navItem(`category:${c.name}`, "", c.name, c.resources.length)).join("")}</div></div>
        </div>`,
          )
          .join("")}
        </div>
        ${this._links()}
      </nav>
      <main>
        <div class="tools">
          ${this._searchField()}
          <button id="collapse-panel" class="icon-button" title="Move to the sidebar" aria-label="Move to the sidebar"><i data-lucide="minimize-2"></i></button>
        </div>
        <header class="hero">
          <div>
            <h1>Find the right React library</h1>
            <p>${total} tools picked by hand. Press a key to add it to your kit.</p>
          </div>
          <div id="keyboard" aria-hidden="true"></div>
        </header>
        <section class="kit-panel" id="kit-panel" aria-labelledby="kit-panel-title" hidden>
          <h2 id="kit-panel-title">Your kit</h2>
          <p>Installs with the package manager of your project, and skips what it already has.</p>
          ${CLASH}
          <div class="actions">
            <button data-action="installKit" title="Write the install command in a terminal of your project">Install in project</button>
            <button data-action="copyKit" class="quiet" title="Copy your kit as text for an AI assistant">Copy for an AI assistant</button>
          </div>
        </section>
        ${this._catalog()}
      </main>
      <aside class="dock" aria-label="Your kit">
        <button data-view="kit" aria-pressed="false">Your kit <span class="num" data-kit-count>0</span></button>
        ${this._kit()}
      </aside>`,
    );
  }

  public getWebviewContent(webview: vscode.Webview): string {
    const seenVersion = this._context.globalState.get<string>(
      ReactToolkitViewProvider.STATE_KEY_SEEN_VERSION,
      "",
    );
    const newCount = this._newResources.length;
    const showNews = seenVersion !== this._version && newCount > 0;

    return this._page(
      webview,
      "sidebar",
      `<div class="tools">
        ${this._searchField()}
        <button id="open-panel" class="icon-button" title="Open as a full panel" aria-label="Open as a full panel"><i data-lucide="maximize-2"></i></button>
      </div>
      ${
        showNews
          ? `<div class="news" id="news">
        <button id="show-new">See ${newCount} new ${newCount === 1 ? "resource" : "resources"}</button>
        <button id="dismiss-new" class="icon-button" title="Dismiss" aria-label="Dismiss"><i data-lucide="x"></i></button>
      </div>`
          : ""
      }
      <span hidden>${MARK}</span>
      <div id="keyboard" aria-hidden="true"></div>
      <section class="tray" aria-label="Your kit">
        <h2><button id="kit-filter" aria-pressed="false" title="Show only your kit">Your kit <span class="num" data-kit-count>0</span></button></h2>
        ${this._kit()}
        ${CLASH}
      </section>
      <main>${this._catalog()}</main>
      ${this._links()}`,
    );
  }

  private get _totalResources(): number {
    return this._categories.reduce((sum, c) => sum + c.resources.length, 0);
  }

  private get _newResources(): Resource[] {
    return this._categories.flatMap((c) => c.resources.filter((r) => r.isNew));
  }

  /** Categories by group, in catalog order. */
  private get _groups(): { name?: string; total: number; categories: Category[] }[] {
    const groups = new Map<string | undefined, Category[]>();
    for (const c of this._categories) {
      groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
    }
    return [...groups].map(([name, categories]) => ({ name, categories, total: categories.reduce((sum, c) => sum + c.resources.length, 0) }));
  }

  private _searchField(): string {
    return `<div class="search" id="field" role="search">
      <i data-lucide="search"></i>
      <button class="scope" id="scope" hidden><span id="scope-name"></span><i data-lucide="x"></i></button>
      <input type="text" id="search" placeholder="Search ${this._totalResources} resources" aria-label="Search resources" autocomplete="off" spellcheck="false">
      <span id="search-results" class="num" role="status"></span>
      <button class="clear" id="clear" aria-label="Clear the search" title="Clear" hidden><i data-lucide="x"></i></button>
      <kbd>/</kbd>
    </div>`;
  }

  private _kit(): string {
    return `<ul id="kit"></ul>
    <p id="kit-empty">Press the plus on a library to add it, then install them together.</p>
    <div id="kit-actions" hidden>
      <button id="install-kit" data-action="installKit" title="Write the install command in a terminal of your project">Install in project</button>
      <button id="copy-kit" data-action="copyKit" title="Copy your kit as text for an AI assistant">Copy for AI</button>
    </div>
    <template id="kit-item"><li><a target="_blank"></a><button class="icon-button"><i data-lucide="x"></i></button></li></template>`;
  }

  private _links(): string {
    return `<a class="star" href="https://github.com/drbarzaga/React-Toolkit" target="_blank">${GITHUB}<span>Star on GitHub</span><i data-lucide="star"></i></a>
    <p class="links">
      <a href="https://github.com/drbarzaga/React-Toolkit/issues/new?template=add-resource.yml" target="_blank">Suggest a resource</a>
      <a href="https://ko-fi.com/dayanperez" target="_blank">Support the project</a>
    </p>`;
  }

  private _catalog(): string {
    const tile = (r: Resource) =>
      `<span class="tile${r.logoIsLight ? " dark" : ""}${r.logo ? "" : " failed"}" data-initial="${[...r.name][0] === "&" ? "#" : [...r.name][0].toUpperCase()}">${r.logo ? `<img src="${r.logo}" alt="" loading="lazy">` : ""}</span>`;
    const row = (r: Resource, category: Category) => `
<li class="row${r.isNew ? " is-new" : ""}" data-id="${r.id}" data-name="${r.name}" data-category="${category.name}"${r.npm ? ` data-npm="${r.npm}"` : ""} data-text="${`${r.name} ${r.description} ${category.name}`.toLowerCase()}">
  <a href="${r.url}" target="_blank">
    <span class="well">${tile(r)}</span>
    <span class="text"><span class="name">${r.name}${r.isNew ? '<span class="new">New</span>' : ""}</span><span class="desc" title="${r.description}">${r.description}</span></span>
  </a>
  <button class="keep icon-button" aria-label="Add ${r.name} to your kit" title="Add to your kit"><i data-lucide="x"></i></button>
</li>`;

    return `<div class="facets" id="facets" role="group" aria-label="Narrow by category" hidden></div>
<div id="list">${this._groups
      .map(
        (g) => `<div class="group" data-name="${g.name ?? ""}">
  ${g.name ? `<h2 class="group-name">${g.name}<span>${g.total} resources</span></h2>` : ""}
  ${g.categories
    .map((c) => {
      const id = `category-${this._categories.indexOf(c)}`;
      return `<section class="category" data-name="${c.name}">
    <h3><button class="category-toggle" aria-expanded="false" aria-controls="${id}"><i data-lucide="${c.icon}"></i><span>${c.name}</span><span class="num" data-count>${c.resources.length}</span><i data-lucide="chevron-down" class="chevron"></i></button></h3>
    <ul class="resources" id="${id}">${c.resources.map((r) => row(r, c)).join("")}</ul>
  </section>`;
    })
    .join("")}
</div>`,
      )
      .join("")}</div>
<section class="no-kit" id="no-kit" aria-labelledby="no-kit-title" hidden>
  <div class="hero">
    <div>
      <h2 id="no-kit-title">Your kit is empty</h2>
      <p>Add the libraries you need and install them all with one command.</p>
      <button id="browse">Browse the catalog</button>
    </div>
    <div id="sockets" aria-hidden="true"></div>
  </div>
  <h3>Or start with a ready-made kit</h3>
  <ul>${this._kits.map((k, i) => `<li><button class="ready" data-kit="${i}">
    <span class="ready-name">${k.name}<span class="add"><i data-lucide="plus"></i>Add ${k.resources.length}</span></span>
    <span class="ready-holds">${k.holds}</span>
    <span class="ready-tiles">${k.resources.map(tile).join("")}</span>
  </button></li>`).join("")}</ul>
</section>
<div id="empty" hidden>
  <h2 id="empty-title"></h2>
  <p id="empty-text"></p>
  <button id="reset" class="button">Show all resources</button>
</div>`;
  }

  private _page(webview: vscode.Webview, mode: "sidebar" | "panel", body: string): string {
    const media = (file: string) =>
      webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, "media", file));
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${media("main.css")}" rel="stylesheet">
  <title>React Toolkit</title>
</head>
<body class="${mode}">
  ${body}
  <script src="${media("icons.js")}"></script>
  <script src="${media("keyboard.js")}"></script>
  <script src="${media("main.js")}"></script>
</body>
</html>`;
  }

  private _getLoadingHtml(): string {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
      <style>
        body { margin:0; display:flex; align-items:center; justify-content:center;
               height:100vh; background:var(--vscode-editor-background);
               font-family:var(--vscode-font-family); color:var(--vscode-foreground); }
        .loading { display:flex; flex-direction:column; align-items:center; gap:10px; opacity:0.5; }
        .spinner { width:20px; height:20px; border:2px solid currentColor;
                   border-top-color:transparent; border-radius:50%;
                   animation:spin 0.7s linear infinite; }
        @keyframes spin { to { transform:rotate(360deg); } }
        p { font-size:12px; margin:0; }
      </style></head><body>
      <div class="loading">
        <div class="spinner"></div>
        <p>Loading resources…</p>
      </div>
    </body></html>`;
  }

  private _getErrorHtml(): string {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
      <style>
        body { margin:0; display:flex; align-items:center; justify-content:center;
               height:100vh; background:var(--vscode-editor-background);
               font-family:var(--vscode-font-family); color:var(--vscode-foreground); }
        .error { display:flex; flex-direction:column; align-items:center; gap:8px;
                 text-align:center; padding:24px; opacity:0.6; }
        p { font-size:12px; margin:0; }
        .title { font-size:13px; font-weight:600; }
      </style></head><body>
      <div class="error">
        <p class="title">Could not load resources</p>
        <p>Check your internet connection<br>and reload the extension.</p>
      </div>
    </body></html>`;
  }
}
