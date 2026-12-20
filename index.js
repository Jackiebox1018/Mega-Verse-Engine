import {
    makeCatalog,
    findForms,
    exact,
    readPack,
    passives,
    label,
    summary,
    statNames,
    title,
    reference,
} from './dex.js';
import { cachedIds, loadForm, clearCache } from './storage.js';

const ctx = () => globalThis.SillyTavern.getContext();
const packKey = 'MVE.Alola.1';
let indexPromise, dialog;
function catalog() {
    return (indexPromise ??= fetch(new URL('./catalog.json', import.meta.url))
        .then((r) => {
            if (!r.ok) throw Error('Missing catalog.json');
            return r.json();
        })
        .then(makeCatalog)
        .catch(() => {
            indexPromise = null;
            throw Error('Check that catalog.json is in the repository root, then reload.');
        }));
}
function pack() {
    const text = ctx().accountStorage.getItem(packKey);
    return text ? readPack(JSON.parse(text)).records : [];
}
function make(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
}
const button = (text, fn, cls = '') => {
    const n = make('button', text, cls);
    n.type = 'button';
    n.onclick = fn;
    return n;
};
const note = (s) => make('p', s, 'mv-note');
function show(tab = 'canon', term = '', filter = 'search') {
    dialog?.close();
    const box = (dialog = make('dialog', null, 'mve02'));
    box.setAttribute('aria-label', 'Mega-Verse Engine');
    const head = make('header'),
        brand = make('div');
    brand.append(make('small', 'MVE   /   0.2'), make('h2', 'Mega-Verse Dex'));
    head.append(
        brand,
        button('Close', () => box.close(), 'mv-quiet'),
    );
    const tabs = make('nav'),
        search = make('input'),
        body = make('section');
    search.type = 'search';
    search.autocomplete = 'off';
    search.autocapitalize = 'none';
    search.enterKeyHint = 'search';
    search.spellcheck = false;
    body.setAttribute('aria-live', 'polite');
    box.append(head, tabs, search, body);
    box.onclose = () => box.remove();
    document.body.append(box);
    box.showModal();
    let epoch = 0;
    const start = (...nodes) => {
        body.replaceChildren(...nodes);
        body.scrollTop = 0;
        return ++epoch;
    };
    const current = (id) => box.open && id === epoch;
    const fail = (e) => start(note(e.message));
    const modes = [
        ['canon', 'PokéAPI'],
        ['alola', 'UBS/UFM'],
        ['saved', 'Storage'],
    ];
    function select(next, value = '', kind = 'search') {
        tab = next;
        filter = kind;
        tabs.replaceChildren(
            ...modes.map(([key, text]) => {
                const b = button(text, () => select(key));
                b.setAttribute('aria-pressed', String(tab === key));
                return b;
            }),
        );
        search.hidden = tab === 'saved';
        search.placeholder = tab === 'canon' ? 'Name, form or PokéAPI ID' : 'Search forms or passives';
        search.setAttribute('aria-label', search.placeholder);
        search.value = value;
        if (tab === 'saved') return storage();
        if (tab === 'alola') return alola();
        return browse(Boolean(value));
    }
    function alola() {
        let rows;
        try {
            rows = pack();
        } catch (e) {
            return fail(e);
        }
        if (!rows.length)
            return start(
                make('h3', 'Add the Alola passives'),
                note('Import your 220-form pack from Files. The pack stays in your SillyTavern account.'),
                button('Open storage', () => select('saved'), 'mv-action'),
            );
        const q = search.value.trim(),
            found = q ? passives(rows, q, filter) : rows;
        start(make('small', found.length + ' / ' + rows.length + '   ·   Ordinary forms'));
        if (!found.length)
            body.append(note('No match in this pack. Edit the search to browse related names.'));
        for (const row of found) {
            const card = make('article');
            card.append(
                make('h3', row.form),
                make('b', label(row)),
                make('p', row.effect),
                make('small', 'UBS/UFM   /   UID ' + row.uid),
            );
            body.append(card);
        }
        return q ? summary(found) : '';
    }
    async function storage() {
        const id = start();
        let count = 0;
        try {
            count = pack().length;
        } catch {
            body.append(note('Invalid saved pack. Import a fresh copy.'));
        }
        const input = make('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.hidden = true;
        const msg = note('');
        input.onchange = async () => {
            const file = input.files?.[0];
            input.value = '';
            if (!file) return;
            try {
                if (file.size > 250000)
                    throw Error('Select the smaller Alola passive JSON, not a full lorebook.');
                const next = readPack(JSON.parse(await file.text()));
                if (!current(id)) return;
                if (count && !confirm('Replace your saved Alola pack with this file?')) return;
                ctx().accountStorage.setItem(packKey, JSON.stringify(next));
                select('alola');
            } catch (e) {
                msg.textContent = e.message;
            }
        };
        body.append(
            make('h3', 'UBS/UFM passives'),
            note(
                count
                    ? count + ' forms saved to this ST account.'
                    : 'Optional. Choose the Alola passive JSON in Files to save it to your ST account.',
            ),
            input,
            button(count ? 'Replace pack' : 'Import Alola pack', () => input.click(), 'mv-action'),
            msg,
        );
        if (count)
            body.append(
                button(
                    'Remove pack',
                    () => {
                        if (confirm('Remove the Alola pack from this ST account?')) {
                            ctx().accountStorage.removeItem(packKey);
                            storage();
                        }
                    },
                    'mv-quiet',
                ),
            );
        const ids = await cachedIds();
        if (!current(id)) return;
        body.append(
            make('h3', 'PokéAPI cache'),
            note(
                ids.size +
                    ' records in this browser. Saved lookups work without PokéAPI while ST is available. Clearing site data can remove them.',
            ),
        );
        if (ids.size)
            body.append(
                button(
                    'Clear PokéAPI cache',
                    async () => {
                        if (!confirm('Clear cached canon records for this browser at this ST address?'))
                            return;
                        try {
                            await clearCache();
                            if (current(id)) storage();
                        } catch (e) {
                            if (current(id)) msg.textContent = e.message;
                        }
                    },
                    'mv-quiet',
                ),
            );
        body.append(
            note(
                'Search runs locally. Opening a canon record sends only its form name to pokeapi.co. The extension never reads chat history.',
            ),
        );
    }
    async function browse(openExact = false) {
        const q = search.value.trim(),
            id = start(note('Opening index…'));
        try {
            const [list, ids] = await Promise.all([catalog(), cachedIds()]);
            if (!current(id)) return;
            const hit = openExact && exact(list, q);
            if (hit) return detail(hit);
            const rows = q ? findForms(list, q, true) : list.filter((r) => ids.has(r.id));
            body.replaceChildren();
            if (!q) {
                body.append(
                    make(
                        'small',
                        list.length.toLocaleString() + ' indexed forms   /   ' + ids.size + ' saved',
                    ),
                    note(
                        'Choose a form for canon stats and Ultra Sun / Ultra Moon moves. Search stays on this device.',
                    ),
                );
                const quick = make('div', null, 'mv-quick');
                for (const s of ['Vikavolt', 'Alolan Raichu', 'Lycanroc', 'Gengar'])
                    quick.append(
                        button(s, () => {
                            search.value = s;
                            browse(true);
                        }),
                    );
                body.append(quick);
                if (rows.length) body.append(make('h3', 'Saved records'));
                else {
                    const card = make('article');
                    card.append(
                        make('h3', 'Bring your Alola passives'),
                        note('Load the 220-form pack from Files to search by Pokémon or passive.'),
                        button('Open storage', () => select('saved'), 'mv-quiet'),
                    );
                    if (!ctx().accountStorage.getItem(packKey)) body.append(card);
                    else {
                        card.replaceChildren(
                            make('h3', 'Alola pack ready'),
                            note('220 ordinary forms and their fixed passives.'),
                            button('Browse UBS/UFM', () => select('alola'), 'mv-quiet'),
                        );
                        body.append(card);
                    }
                }
            } else body.append(make('small', rows.length + ' matches   /   Choose a form'));
            if (q && !rows.length)
                body.append(
                    note(
                        'No indexed form found. Try a shorter name. Custom forms are outside the canon index.',
                    ),
                );
            let offset = 0;
            function more() {
                const slice = rows.slice(offset, offset + 40);
                offset += slice.length;
                for (const row of slice) {
                    const btn = button('', () => detail(row), 'mv-row');
                    btn.append(
                        make('span', row.name),
                        make('small', (ids.has(row.id) ? 'Saved   ·   ' : '') + 'ID ' + row.id),
                    );
                    body.append(btn);
                }
                if (offset < rows.length) {
                    const b = button(
                        'More forms',
                        () => {
                            b.remove();
                            more();
                        },
                        'mv-quiet',
                    );
                    body.append(b);
                }
            }
            more();
        } catch (e) {
            if (current(id)) fail(e);
        }
    }
    async function detail(form, refresh = false) {
        search.blur();
        const id = start(
            button('‹ Results', () => browse(), 'mv-quiet'),
            note('Looking up ' + form.name + '…'),
        );
        let hit;
        try {
            hit = await loadForm(form, refresh);
        } catch (e) {
            if (current(id))
                body.replaceChildren(
                    button('‹ Results', () => browse(), 'mv-quiet'),
                    note(e.message),
                    button('Try again', () => detail(form), 'mv-action'),
                );
            return;
        }
        if (!current(id)) return;
        const { data, source } = hit;
        const controls = make('div', null, 'mv-split');
        controls.append(
            button('‹ Results', () => browse(), 'mv-quiet'),
            button('Refresh', () => detail(form, true), 'mv-quiet'),
        );
        body.replaceChildren(
            controls,
            make('small', source + '   /   ' + new Date(data.when).toLocaleDateString()),
            make('h2', data.name),
        );
        const sw = make('div', null, 'mv-quick'),
            card = make('article');
        function draw(old) {
            const p = old ? data.gen7 : data.current;
            sw.replaceChildren();
            if (data.gen7)
                sw.append(
                    button('Gen VII estimate', () => draw(true), old ? 'mv-action' : ''),
                    button('Current', () => draw(false), old ? '' : 'mv-action'),
                );
            card.replaceChildren(
                make('small', (old ? 'GEN VII ESTIMATE' : 'CURRENT CANON') + '   /   BST ' + p.total),
                make('h3', p.types.join(' / ')),
                make('p', p.abilities.join(' · ')),
            );
            const block = make('div', null, 'mv-grid');
            p.values.forEach((v, i) => {
                const cell = make('div');
                cell.append(make('small', statNames[i]), make('b', v));
                block.append(cell);
            });
            card.append(
                block,
                note(
                    old
                        ? 'Reconstructed from PokéAPI history. No UBS/UFM edits.'
                        : 'PokéAPI default data. No UBS/UFM edits.',
                ),
            );
        }
        body.append(sw, card);
        draw(Boolean(data.gen7));
        body.append(
            make('h3', 'Ultra Sun / Ultra Moon'),
            note('Canonical learnset only. Availability and project changes are separate.'),
        );
        if (!data.moves.length)
            body.append(
                note('No USUM move records for this exact form. No moves were borrowed from other versions.'),
            );
        const methods = [...new Set(data.moves.map((m) => m.method))].sort(
            (a, b) => Number(b === 'level-up') - Number(a === 'level-up'),
        );
        for (const key of methods) {
            const group = data.moves.filter((m) => m.method === key),
                wrap = make('details');
            wrap.open = key === 'level-up';
            wrap.append(make('summary', title(key) + ' · ' + group.length));
            for (const m of group) {
                const row = make('div', null, 'mv-move');
                row.append(make('span', m.name));
                if (key === 'level-up')
                    row.append(make('small', m.level ? 'Lv. ' + m.level : 'Lv. 0 / evolution'));
                wrap.append(row);
            }
            body.append(wrap);
        }
        return reference(data);
    }
    search.oninput = () => {
        filter = 'search';
        if (tab === 'canon') browse();
        else alola();
    };
    search.onkeydown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (tab === 'canon') browse(true);
        }
        e.stopPropagation();
    };
    return select(tab, term, filter);
}

const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = ctx();
for (const [name, help] of Object.entries({
    mve: 'Open Mega-Verse Engine or look up a canon form.',
    mvcanon: 'PokéAPI stats and USUM moves for a form or ID.',
    mvdata: 'Return a compact PokéAPI line to STscript without opening a panel.',
    mvdex: 'Browse the imported UBS/UFM passive pack.',
    mvpassive: 'Look up an exact ordinary UBS/UFM form.',
    mvholders: 'Find exact passive holders in the Alola pack.',
    mvget: 'Return an Alola passive to STscript without opening a panel.',
})) {
    SlashCommandParser.addCommandObject(
        SlashCommand.fromProps({
            name,
            helpString: help,
            unnamedArgumentList: [
                SlashCommandArgument.fromProps({
                    description: help,
                    typeList: ARGUMENT_TYPE.STRING,
                    isRequired: !['mve', 'mvdex'].includes(name),
                }),
            ],
            callback: async (_, value) => {
                const q = String(value ?? '').trim();
                try {
                    if (name === 'mvget') return summary(passives(pack(), q));
                    if (name === 'mvdata') {
                        const form = exact(await catalog(), q);
                        return form ? reference((await loadForm(form)).data) : '';
                    }
                    if (name === 'mve' || name === 'mvcanon') return (await show('canon', q)) ?? '';
                    return (
                        (await show(
                            'alola',
                            q,
                            name === 'mvholders' ? 'holders' : name === 'mvpassive' ? 'form' : 'search',
                        )) ?? ''
                    );
                } catch (e) {
                    globalThis.toastr?.error(e.message, 'Mega-Verse Engine');
                    return '';
                }
            },
        }),
    );
}
function mount() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('mve-open')) return;
    const btn = make('div', null, 'list-group-item flex-container flexGap5');
    btn.id = 'mve-open';
    btn.tabIndex = 0;
    btn.setAttribute('role', 'button');
    btn.append(
        make('div', null, 'fa-solid fa-book-open extensionsMenuExtensionButton'),
        make('span', 'Mega-Verse Dex'),
    );
    btn.onclick = () => show();
    btn.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') btn.click();
    };
    menu.append(btn);
}
mount();
ctx().eventSource.on(ctx().event_types.APP_READY, mount);
