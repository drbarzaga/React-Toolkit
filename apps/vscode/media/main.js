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

    const rowsOf = new Map(categories.map(category => [category, [...category.querySelectorAll('.row')]]));
    const groups = [...document.querySelectorAll('.group')];
    const placeholder = search.placeholder;

    let view = 'all'; // all | kit | new | group:<name> | category:<name>
    let favorites = [];
    let expanded = new Set();
    let moving = null;

    // ── Filters ──
    /** By the start of its words: "form" is Forms, not Popular Platforms */
    const named = (category, words) => words.every(word => ` ${category.dataset.name.toLowerCase()}`.includes(` ${word}`));

    function apply() {
        const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
        const filtering = words.length > 0 || view !== 'all';
        const kept = new Set(favorites);
        const facets = [];
        let visible = 0;

        for (const category of categories) {
            const group = category.closest('.group').dataset.name;
            const inView = !/^(category|group):/.test(view) || view === `category:${category.dataset.name}` || view === `group:${group}`;
            let count = 0;
            for (const row of rowsOf.get(category)) {
                const show = inView &&
                    (view !== 'kit' || kept.has(row.dataset.id)) &&
                    (view !== 'new' || row.classList.contains('is-new')) &&
                    words.every(word => row.dataset.text.includes(word));
                row.hidden = !show;
                if (show) { count++; }
            }
            visible += count;
            if (count) { facets.push({ name: category.dataset.name, count, named: named(category, words) }); }
            category.hidden = count === 0;
            category.querySelector('[data-count]').textContent = count;
            const open = isPanel || filtering || expanded.has(category.dataset.name);
            category.classList.toggle('open', open);
            category.querySelector('.category-toggle').setAttribute('aria-expanded', String(open));
        }
        for (const group of groups) {
            group.hidden = !group.querySelector('.category:not([hidden])');
        }
        sortByMatch(words);
        syncField(words, visible, facets);
        document.body.classList.toggle('searching', words.length > 0);
        document.body.classList.toggle('mixed', words.length > 0 && facets.length > 1);

        document.body.classList.toggle('filtering', filtering);
        document.body.classList.toggle('kit-view', view === 'kit');
        for (const item of document.querySelectorAll('[data-view]')) {
            item.setAttribute('aria-pressed', String(item.dataset.view === view));
        }
        for (const group of document.querySelectorAll('.nav-group')) {
            const open = [...group.querySelectorAll('[data-view]')].some(item => item.dataset.view === view);
            group.classList.toggle('open', open);
            group.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', String(open));
        }
        const noKit = view === 'kit' && !kit.children.length;
        document.body.classList.toggle('no-kit-view', noKit);
        $('no-kit').hidden = !noKit;
        $('kit-panel')?.toggleAttribute('hidden', view !== 'kit' || noKit);
        $('kit-filter')?.setAttribute('aria-pressed', String(view === 'kit'));
        $('list').hidden = visible === 0;
        $('empty').hidden = visible > 0 || noKit;
        if (visible === 0) {
            $('empty-title').textContent = `Nothing matches “${search.value.trim()}”`;
            $('empty-text').textContent = view === 'all' ? 'Try a broader word.' : 'You are searching inside one section. Try all resources.';
        }
    }

    /** Best matches first: names that start like the search, then the category, then names, then descriptions */
    function sortByMatch(words) {
        const query = search.value.trim().toLowerCase();
        const has = text => words.every(word => text.toLowerCase().includes(word));
        const rankRow = row => !words.length ? 0 : row.dataset.name.toLowerCase().startsWith(query) ? 0 : has(row.dataset.name) ? 2 : 3;
        const place = (parent, items, rank) => {
            const sorted = [...items].sort((a, b) => rank(a) - rank(b));
            if (sorted.some((item, i) => parent.children[parent.children.length - sorted.length + i] !== item)) { parent.append(...sorted); }
        };
        const ranks = new Map();
        for (const [category, own] of rowsOf) {
            place(own[0].parentElement, own, rankRow);
            const inRows = Math.min(9, ...own.filter(row => !row.hidden).map(rankRow));
            ranks.set(category, !words.length ? 0 : named(category, words) ? Math.min(1, inRows) : inRows);
        }
        const inGroup = group => categories.filter(category => category.parentElement === group);
        for (const group of groups) { place(group, inGroup(group), category => ranks.get(category)); }
        place($('list'), groups, group => Math.min(...inGroup(group).map(category => ranks.get(category))));
    }

    /** The field says where it searches and what it found */
    function syncField(words, visible, facets) {
        const scope = view === 'all' ? '' : view === 'kit' ? 'Your kit' : view === 'new' ? 'New' : view.slice(view.indexOf(':') + 1);
        $('scope').hidden = !scope;
        $('scope-name').textContent = scope;
        $('scope').setAttribute('aria-label', `Searching in ${scope}. Search everywhere`);
        search.placeholder = scope ? 'Search here' : placeholder;
        $('clear').hidden = !search.value;
        $('search-results').textContent = words.length ? isPanel ? `${visible} ${visible === 1 ? 'result' : 'results'}` : visible : '';
        $('facets').hidden = !words.length || facets.length < 2;
        $('facets').scrollLeft = 0;
        $('facets').replaceChildren(...(words.length ? facets.sort((a, b) => b.named - a.named || b.count - a.count) : []).map(({ name, count }) => {
            const button = document.createElement('button');
            const number = document.createElement('span');
            number.className = 'num';
            number.textContent = count;
            button.append(name, number);
            button.addEventListener('click', () => { setView(`category:${name}`); search.focus(); });
            return button;
        }));
        markMatches(words);
    }

    /** Paints what matched without touching the page's elements */
    function markMatches(words) {
        if (!('highlights' in CSS)) { return; }
        const ranges = [];
        for (const row of words.length ? rows : []) {
            if (row.hidden) { continue; }
            for (const { firstChild: node } of row.querySelectorAll('.name, .desc')) {
                const text = node?.nodeValue?.toLowerCase() ?? '';
                for (const word of words.filter(w => w.length > 1)) {
                    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
                        const range = new Range();
                        range.setStart(node, at);
                        range.setEnd(node, at + word.length);
                        ranges.push(range);
                    }
                }
            }
        }
        CSS.highlights.set('match', new Highlight(...ranges));
    }

    /** The field climbs over the keyboard when a search starts, instead of jumping */
    function glide(change) {
        const tools = document.querySelector('.tools');
        const before = tools.getBoundingClientRect().top;
        const idle = !document.body.classList.contains('searching');
        change();
        const distance = before - tools.getBoundingClientRect().top;
        if (!idle || distance <= 0 || reduced.matches) { return; }
        for (const el of [tools, $('facets'), $('list')]) {
            el.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        }
    }

    function clearSearch() {
        search.value = '';
        apply();
        search.focus();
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
        // There is nothing to find in an empty kit
        if (view === 'kit' && !kit.children.length) { view = 'all'; }
        glide(() => {
            apply();
            window.scrollTo(0, 0);
        });
    });
    $('clear').addEventListener('click', clearSearch);
    $('scope').addEventListener('click', () => {
        setView('all');
        search.focus();
    });
    $('field').addEventListener('mousedown', event => {
        if (event.target.closest('input, button')) { return; }
        event.preventDefault();
        search.focus();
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

    // ── The catalog as a 3D keyboard: every key is a library, the wide one opens the kit ──
    // Repeats what the list offers, so it is only for the pointer. Geometry in catalog/keyboard.mjs.
    const SIZE = isPanel ? 88 : 62;
    const deck = isPanel
        ? { key: SIZE, gap: 12, height: 19, width: 1700, tall: 280, at: [250, 145], left: 66 }
        : { key: SIZE, gap: 8, height: 14, width: 700, tall: 156, at: [138, 78], left: -80 };
    const { shapes, matrix, cells } = keyboard(deck);
    const mark = document.querySelector('.mark')?.innerHTML ?? '';

    /** With `slots`, only the holes, the wide key and the first keys around it, to be filled later */
    function drawKeys(box, slots) {
        const id = part => `${box.id}-${part}`;
        const n = SIZE * 0.56;
        const near = new Set(slots && cells.filter(c => !c.wide)
            .sort((a, b) => Math.hypot(a.x - deck.at[0], a.y - deck.at[1]) - Math.hypot(b.x - deck.at[0], b.y - deck.at[1])).slice(0, slots));
        box.innerHTML = `<svg width="${deck.width}" height="${deck.tall}">
            <defs>${Object.entries(shapes).map(([name, s]) => `<path id="${id(name)}" d="${s.top}"/><path id="${id(name)}-body" d="${s.body}"/><clipPath id="${id(name)}-room"><path d="${s.room}"/></clipPath>`).join('')}</defs>
            ${cells.map(cell => {
                const { x, y, wide } = cell;
                const name = id(wide ? 'two' : 'one');
                const cap = `<g class="cap"><use class="body" href="#${name}-body"/><use class="top" href="#${name}"/><g transform="${matrix}">${wide
                    ? `<g class="key-mark" transform="translate(${-SIZE * 0.85} ${-SIZE * 0.22}) scale(${SIZE * 0.0185})">${mark}</g><text x="${mark ? -SIZE * 0.29 : 0}" dy="0.34em" style="font-size:${SIZE * 0.29}px"${mark ? '' : ' text-anchor="middle"'}>Your kit</text>`
                    : `<image x="${-n / 2}" y="${-n / 2}" width="${n}" height="${n}"/>`}</g></g>`;
                return `<g class="key${wide ? ' wide' : ''}${near.has(cell) ? ' slot' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" clip-path="url(#${name}-room)">
                    ${slots ? `<use class="hole" href="#${name}" y="${deck.height}"/>` : ''}
                    ${!slots || wide || near.has(cell) ? cap : ''}
                    ${slots ? '' : `<use class="hit" href="#${name}"/>`}
                </g>`;
            }).join('')}
        </svg>`;
        return [...box.querySelectorAll('.key')];
    }

    function keyboardLogos() {
        const seen = new Set();
        const lists = categories.map(category => [...category.querySelectorAll('.row[data-npm]')].filter(row => {
            const src = row.querySelector('.tile img')?.src ?? '';
            // Our own vector logos stay sharp at an angle
            return src.includes('/logos/') && !src.includes('/official/') && src.endsWith('.svg') && !seen.has(src) && seen.add(src);
        }));
        return [0, 1, 2, 3].flatMap(n => lists.flatMap(list => list[n] ?? []));
    }

    function drawKeyboard() {
        const logos = keyboardLogos();
        if (!logos.length) { return []; }
        const keys = drawKeys($('keyboard'));
        // The left side is always in view: it gets the first logos
        const order = keys.map((el, i) => ({ el, ...cells[i] })).filter(k => !k.wide).sort((a, b) => a.x - b.x);
        order.forEach(({ el }, i) => {
            const row = logos[i % logos.length];
            el.dataset.id = row.dataset.id;
            el.classList.toggle('dark', row.querySelector('.tile').classList.contains('dark'));
            el.querySelector('image').setAttribute('href', row.querySelector('img').src);
            el.addEventListener('click', () => toggle(row.dataset.id, row, el.querySelector('image')));
            el.addEventListener('pointerenter', () => labelKey(row.dataset.name));
            el.addEventListener('pointerleave', () => labelKey());
        });
        keys.find(key => key.classList.contains('wide')).addEventListener('click', () => setView('kit'));
        return keys;
    }

    /** The wide key names the library under the pointer */
    function labelKey(name) {
        const text = $('keyboard').querySelector('text');
        if (!text) { return; }
        text.textContent = name ?? (kit.children.length ? `Your kit ${kit.children.length}` : 'Your kit');
        text.style.fontSize = `${Math.min(SIZE * 0.29, SIZE * 2.4 / text.textContent.length)}px`;
    }

    const keys = drawKeyboard();
    labelKey();

    // ── Ready-made kits: their keys drop into the sockets before you choose ──
    const slots = drawKeys($('sockets'), 6).filter(key => key.classList.contains('slot'));
    for (const ready of document.querySelectorAll('.ready')) {
        const tiles = [...ready.querySelectorAll('.tile')];
        const show = () => slots.forEach((slot, i) => {
            const src = tiles[i]?.querySelector('img')?.src;
            slot.classList.toggle('filled', Boolean(src));
            if (!src) { return; }
            slot.querySelector('image').setAttribute('href', src);
            slot.classList.toggle('dark', tiles[i].classList.contains('dark'));
            slot.querySelector('.cap').style.transitionDelay = `${i * 35}ms`;
        });
        const hide = () => slots.forEach(slot => slot.classList.remove('filled'));
        ready.addEventListener('pointerenter', show);
        ready.addEventListener('focus', show);
        ready.addEventListener('pointerleave', hide);
        ready.addEventListener('blur', hide);
        ready.addEventListener('click', () => {
            window.scrollTo(0, 0);
            vscode.postMessage({ command: 'addKit', index: Number(ready.dataset.kit) });
        });
    }
    $('browse').addEventListener('click', () => {
        search.value = '';
        setView('all');
    });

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
        for (const button of document.querySelectorAll('[data-action="installKit"]')) { button.hidden = !saved.some(row => row.dataset.npm); }
        document.querySelector('.dock')?.toggleAttribute('hidden', saved.length === 0);

        const kept = new Set(favorites);
        for (const key of keys) { key.classList.toggle('on', kept.has(key.dataset.id)); }
        labelKey();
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

    function toggle(id, row, key) {
        row ??= rows.find(r => r.dataset.id === id);
        const tile = favorites.includes(id) ? tileInKit(id) : key ?? row.querySelector('.tile');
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
        } else if (data.command === 'setClashes') {
            $('clash').hidden = data.clashes.length === 0;
            $('clash').querySelector('ul').replaceChildren(...data.clashes.map(text => Object.assign(document.createElement('li'), { textContent: text })));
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
    });
    for (const button of document.querySelectorAll('[data-action]')) {
        button.addEventListener('click', () => vscode.postMessage({ command: button.dataset.action }));
    }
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
            clearSearch();
            return;
        }
        if (event.key === 'Backspace' && event.target === search && !search.value && view !== 'all') {
            setView('all');
            return;
        }
        if (event.key === 'Enter' && event.target === search && search.value.trim() && !event.isComposing) {
            document.querySelector('.category.open .row:not([hidden]) > a')?.focus();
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
    document.querySelectorAll('.row .tile, .ready .tile').forEach(watchLogo);

    apply();
    search.focus();
})();
