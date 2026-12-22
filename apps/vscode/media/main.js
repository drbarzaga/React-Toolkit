(function () {
    const vscode = acquireVsCodeApi();
    const isPanel = document.body.classList.contains('panel');
    const $ = id => document.getElementById(id);

    // Icons inside <template> are not in the document, so draw that one apart
    const kitItem = $('kit-item').content.firstElementChild;
    document.body.append(kitItem);
    lucide.createIcons();
    kitItem.remove();

    const search = $('search');
    const kit = $('kit');
    const rows = [...document.querySelectorAll('.row')];
    const categories = [...document.querySelectorAll('.category')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    let view = 'all'; // all | kit | new | category:<name>
    let favorites = [];
    let expanded = new Set();
    let moving = null;

    // ── Filters ──
    function apply() {
        const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
        const filtering = words.length > 0 || view !== 'all';
        const kept = new Set(favorites);
        let visible = 0;

        for (const category of categories) {
            const inView = !view.startsWith('category:') || view === `category:${category.dataset.name}`;
            let count = 0;
            for (const row of category.querySelectorAll('.row')) {
                const show = inView &&
                    (view !== 'kit' || kept.has(row.dataset.id)) &&
                    (view !== 'new' || row.classList.contains('is-new')) &&
                    words.every(word => row.dataset.text.includes(word));
                row.hidden = !show;
                if (show) { count++; }
            }
            visible += count;
            category.hidden = count === 0;
            category.querySelector('[data-count]').textContent = count;
            const open = isPanel || filtering || expanded.has(category.dataset.name);
            category.classList.toggle('open', open);
            category.querySelector('.category-toggle').setAttribute('aria-expanded', String(open));
        }
        for (const group of document.querySelectorAll('.group')) {
            group.hidden = !group.querySelector('.category:not([hidden])');
        }

        document.body.classList.toggle('filtering', filtering);
        document.body.classList.toggle('kit-view', view === 'kit');
        for (const item of document.querySelectorAll('[data-view]')) {
            item.setAttribute('aria-pressed', String(item.dataset.view === view));
        }
        $('kit-filter')?.setAttribute('aria-pressed', String(view === 'kit'));
        $('search-results').textContent = words.length ? visible : '';
        $('list').hidden = visible === 0;
        $('empty').hidden = visible > 0;
        if (visible === 0) {
            const emptyKit = view === 'kit' && !words.length;
            $('empty-title').textContent = emptyKit ? 'Your kit is empty' : `Nothing matches “${search.value.trim()}”`;
            $('empty-text').textContent = emptyKit
                ? 'Press the plus on a library to add it, then install them together.'
                : view === 'all' ? 'Try a broader word.' : 'You are searching inside one section. Try all resources.';
        }
    }

    function setView(next) {
        view = next;
        apply();
        window.scrollTo(0, 0);
    }

    for (const item of document.querySelectorAll('[data-view]')) {
        // The kit button also leads back to the catalog
        item.addEventListener('click', () => setView(item.dataset.view === 'kit' && view === 'kit' ? 'all' : item.dataset.view));
    }
    $('kit-filter')?.addEventListener('click', () => setView(view === 'kit' ? 'all' : 'kit'));
    search.addEventListener('input', () => {
        apply();
        window.scrollTo(0, 0);
    });
    $('reset').addEventListener('click', () => {
        search.value = '';
        setView('all');
        search.focus();
    });

    // ── Categories (they stay open in the panel) ──
    for (const category of categories) {
        category.querySelector('.category-toggle').addEventListener('click', () => {
            if (isPanel || document.body.classList.contains('filtering')) { return; }
            const { name } = category.dataset;
            if (!expanded.delete(name)) { expanded.add(name); }
            apply();
            vscode.postMessage({ command: 'saveState', expandedCategories: [...expanded] });
        });
    }

    // ── Kit ──
    const tileInKit = id => [...kit.children].find(item => item.dataset.id === id)?.querySelector('.tile');

    function renderKit() {
        const saved = favorites
            .map(id => rows.find(row => row.dataset.id === id))
            .filter(Boolean)
            .reverse(); // Last added first
        kit.replaceChildren(...saved.map(row => {
            const item = kitItem.cloneNode(true);
            const { id, name } = row.dataset;
            item.dataset.id = id;
            const link = item.querySelector('a');
            link.href = row.querySelector('a').href;
            link.title = name;
            const tile = row.querySelector('.tile').cloneNode(true);
            tile.querySelector('img')?.setAttribute('loading', 'eager');
            watchLogo(tile);
            link.prepend(tile);
            link.setAttribute('aria-label', name);
            const remove = item.querySelector('button');
            remove.title = 'Remove from your kit';
            remove.setAttribute('aria-label', `Remove ${name} from your kit`);
            return item;
        }));
        for (const el of document.querySelectorAll('[data-kit-count]')) { el.textContent = saved.length; }
        $('kit-empty').hidden = saved.length > 0;
        $('kit-actions').hidden = saved.length === 0;
        $('install-kit').hidden = !saved.some(row => row.dataset.npm);
        document.querySelector('.dock')?.toggleAttribute('hidden', saved.length === 0);

        const kept = new Set(favorites);
        for (const row of rows) {
            const on = kept.has(row.dataset.id);
            row.classList.toggle('kept', on);
            const button = row.querySelector('.keep');
            button.title = on ? 'Remove from your kit' : 'Add to your kit';
            button.setAttribute('aria-label', on ? `Remove ${row.dataset.name} from your kit` : `Add ${row.dataset.name} to your kit`);
        }
    }

    /** The tile travels between its recess and the kit. */
    function travel({ id, from, row }) {
        const tile = row.querySelector('.tile');
        const target = favorites.includes(id) ? tileInKit(id) : tile;
        const end = target?.getBoundingClientRect();
        if (reduced.matches || !from?.width || !end?.width) { return; }
        const ghost = tile.cloneNode(true);
        ghost.classList.add('ghost');
        Object.assign(ghost.style, { left: `${end.left}px`, top: `${end.top}px`, width: `${end.width}px`, height: `${end.height}px` });
        document.body.append(ghost);
        target.style.opacity = '0';
        ghost.animate([
            { transform: `translate(${from.left - end.left}px, ${from.top - end.top}px) scale(${from.width / end.width})` },
            { transform: 'none' },
        ], { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }).finished.finally(() => {
            ghost.remove();
            target.style.opacity = '';
        });
    }

    function toggle(id, row) {
        row ??= rows.find(r => r.dataset.id === id);
        const tile = favorites.includes(id) ? tileInKit(id) : row.querySelector('.tile');
        moving = { id, row, from: tile?.getBoundingClientRect() };
        vscode.postMessage({ command: 'toggleFavorite', id });
    }

    document.addEventListener('click', event => {
        const keep = event.target.closest('.keep');
        if (keep) {
            const row = keep.closest('.row');
            toggle(row.dataset.id, row);
        }
        const remove = event.target.closest('#kit button');
        if (remove) { toggle(remove.closest('li').dataset.id); }
    });

    // ── Messages from the extension ──
    window.addEventListener('message', ({ data }) => {
        if (data.command === 'setState') {
            expanded = new Set(data.expandedCategories);
            apply();
        } else if (data.command === 'setFavorites') {
            favorites = data.favorites;
            renderKit();
            apply();
            if (moving) { travel(moving); }
            moving = null;
        }
    });
    if (!isPanel) { vscode.postMessage({ command: 'getState' }); }
    vscode.postMessage({ command: 'getFavorites' });

    // ── News, and moving between sidebar and panel ──
    function dismissNews() {
        $('news')?.remove();
        vscode.postMessage({ command: 'dismissNew' });
    }
    $('dismiss-new')?.addEventListener('click', dismissNews);
    $('show-new')?.addEventListener('click', () => {
        search.value = '';
        setView('new');
        dismissNews();
        $('list').insertAdjacentHTML('beforebegin', '<button id="leave-new" class="button">Show all resources</button>');
        $('leave-new').addEventListener('click', () => {
            $('leave-new').remove();
            setView('all');
        });
    });
    $('install-kit').addEventListener('click', () => vscode.postMessage({ command: 'installKit' }));
    $('copy-kit').addEventListener('click', () => vscode.postMessage({ command: 'copyKit' }));
    $('open-panel')?.addEventListener('click', () => vscode.postMessage({ command: 'openPanel' }));
    $('collapse-panel')?.addEventListener('click', () => vscode.postMessage({ command: 'collapsePanel' }));

    // ── Keyboard: "/" searches, up and down walk the results ──
    document.addEventListener('keydown', event => {
        if (event.key === '/' && event.target !== search) {
            event.preventDefault();
            search.focus();
            search.select();
            return;
        }
        if (event.key === 'Escape' && event.target === search && search.value) {
            search.value = '';
            apply();
            return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') { return; }
        const links = [...document.querySelectorAll('.category.open .row:not([hidden]) > a')].filter(a => a.offsetParent);
        const at = links.indexOf(document.activeElement);
        if (at < 0 && (event.target !== search || event.key === 'ArrowUp')) { return; }
        event.preventDefault();
        if (at === 0 && event.key === 'ArrowUp') { search.focus(); return; }
        const next = links[at + (event.key === 'ArrowDown' ? 1 : -1)];
        next?.focus({ preventScroll: true });
        next?.parentElement.scrollIntoView({ block: 'nearest' });
    });

    // ── Logos that fail to load show the initial instead ──
    function watchLogo(tile) {
        const img = tile.querySelector('img');
        if (!img) { return; }
        const fail = () => tile.classList.add('failed');
        if (img.complete && img.naturalWidth === 0) { fail(); }
        img.addEventListener('error', fail);
    }
    document.querySelectorAll('.row .tile').forEach(watchLogo);

    apply();
    search.focus();
})();
