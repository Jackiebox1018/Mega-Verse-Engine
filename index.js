import {
    makeCatalog,
    findForms,
    exact,
    validate,
    resolved,
    bst,
    matchAlola,
    alolaLine,
    evoLabel,
    auditBook,
    label,
    summary,
    statNames,
    title,
    reference,
} from './dex.js';
import { cachedIds, loadForm, clearCache } from './storage.js';

const ctx = () => globalThis.SillyTavern.getContext();
const legacyKey = 'MVE.Alola.1',
    packKey = 'MVE.Alola.2';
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
    const text = ctx().accountStorage.getItem(packKey) || ctx().accountStorage.getItem(legacyKey);
    return text ? validate(JSON.parse(text)).records : [];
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
function show(tab = 'alola', term = '', filter = 'search') {
    dialog?.close();
    const box = (dialog = make('dialog', null, 'mve02'));
    box.setAttribute('aria-label', 'Mega-Verse Engine');
    const head = make('header'),
        brand = make('div');
    brand.append(make('small', 'MVE   /   0.3'), make('h2', 'Mega-Verse Dex'));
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
        ['alola', 'UBS/UFM'],
        ['canon', 'PokéAPI'],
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
        if (tab === 'alola') {
            mode = 'All';
            return alola(true);
        }
        return browse(Boolean(value));
    }
    let mode = 'All',
        sort = 'Dex',
        local;
    const project = () => (local ??= pack());
    function alola(openExact = false, offset = 0) {
        let rows;
        try {
            rows = project();
        } catch (e) {
            return fail(e);
        }
        if (!rows.length) {
            start(
                make('h3', 'Add your Alola Dex'),
                note('Choose the UBS/UFM 0.3 JSON in Storage. Your old 0.2 passive pack also works.'),
                button('Open storage', () => select('saved'), 'mv-action'),
            );
            return '';
        }
        const full = Boolean(rows[0].base),
            q = search.value.trim();
        search.hidden = false;
        search.placeholder = full ? 'Name, Alola #, type or ability' : 'Search forms or passives';
        search.setAttribute('aria-label', search.placeholder);
        let found = matchAlola(rows, q, filter);
        const best = matchAlola(rows, q, 'form');
        if (openExact && q && best.length === 1 && filter !== 'holders') return profile(best[0], 0);
        const hasChanges = (r) => r.patch && Object.keys(r.patch).length;
        const options = {
            All: (r) => true,
            Changes: hasChanges,
            Passives: (r) => r.passives.length,
            Review: (r) => !!r.review,
        };
        if (!full) mode = 'All';
        found = found.filter(options[mode]);
        if (!q || !best.length)
            found.sort((a, b) =>
                sort === 'Dex' && full ? (a.number || 999) - (b.number || 999) : a.form.localeCompare(b.form),
            );
        start();
        if (full) {
            const controls = make('div', null, 'mv-chips');
            for (const key of Object.keys(options)) {
                const b = button(
                    key,
                    () => {
                        mode = key;
                        alola();
                    },
                    mode === key ? 'mv-action' : '',
                );
                b.setAttribute('aria-pressed', String(mode === key));
                controls.append(b);
            }
            body.append(controls);
        } else
            body.append(
                note('0.2 passive view. Import the 0.3 pack to add stats, evolutions and comparisons.'),
            );
        const line = make('div', null, 'mv-split');
        line.append(
            make(
                'small',
                found.length +
                    ' / ' +
                    rows.length +
                    ' forms' +
                    (filter === 'holders' ? ' · Passive only' : ''),
            ),
        );
        if (full)
            line.append(
                button(
                    sort === 'Dex' ? 'Sort A–Z' : 'Sort by #',
                    () => {
                        sort = sort === 'Dex' ? 'Name' : 'Dex';
                        alola();
                    },
                    'mv-sort',
                ),
            );
        body.append(line);
        if (!found.length) body.append(note('No match. Try All or a shorter search.'));
        const list = make('div', null, 'mv-list');
        for (const row of found) {
            const b = button('', () => profile(row, body.scrollTop), 'mv-species');
            const info = make('span'),
                p = resolved(row);
            const sub = row.byMain ? 'Depends on ability' : label(row);
            const stage =
                p.evo?.length === 1
                    ? '→ ' + p.evo[0][0]
                    : p.evo?.length > 1
                      ? p.evo.length + ' branches'
                      : 'No active passive';
            info.append(make('strong', row.form), make('small', sub || stage, sub ? '' : 'mv-stage'));
            const num = make(
                'span',
                row.number ? '#' + String(row.number).padStart(3, '0') : full ? 'EX' : '',
                'mv-num',
            );
            b.append(num, info);
            if (full) b.append(make('small', p.types.join(' / '), 'mv-typing'));
            b.append(make('span', row.review ? '!' : '›', row.review ? 'mv-warn' : 'mv-go'));
            list.append(b);
        }
        body.append(list);
        body.scrollTop = offset;
        return q ? summary(found.filter((r) => r.passives.length)) : '';
    }
    function profile(r, offset) {
        search.blur();
        search.hidden = true;
        const rows = project(),
            top = make('div', null, 'mv-split');
        top.append(
            button('‹ Results', () => alola(false, offset), 'mv-quiet'),
            make('small', r.number ? 'ALOLA   /   #' + String(r.number).padStart(3, '0') : 'UBS/UFM'),
        );
        start(top, make('h2', r.form));
        if (!r.base) {
            body.append(make('b', label(r)), make('p', r.effect));
            return r.passives.length ? summary([r]) : '';
        }
        const p = resolved(r),
            base = r.base;
        const group = make('div', null, 'mv-quick'),
            box = make('div', null, 'mv-profile');
        body.append(group, box);
        const fields = {
            types: 'Typing',
            main: 'Main',
            hidden: 'Hidden',
            growth: 'Growth',
            evo: 'Evolution',
        };
        const desc = (field, v) =>
            field === 'evo'
                ? v.map(evoLabel).join(' / ') || 'No next stage'
                : Array.isArray(v)
                  ? v.join(' / ')
                  : v || 'None';
        function draw(compare) {
            group.replaceChildren(
                button('UBS/UFM', () => draw(false), compare ? '' : 'mv-action'),
                button('Compare USUM', () => draw(true), compare ? 'mv-action' : ''),
            );
            box.replaceChildren();
            body.scrollTop = 0;
            if (compare) {
                const table = make('table'),
                    hdr = make('tr');
                for (const h of ['Field', 'USUM', 'UBS/UFM']) hdr.append(make('th', h));
                table.append(hdr);
                function row(k, a, b) {
                    const tr = make('tr');
                    tr.append(make('th', k), make('td', a), make('td', b, a === b ? '' : 'mv-up'));
                    table.append(tr);
                }
                row('Type', base.types.join('/'), p.types.join('/'));
                statNames.forEach((key, i) => row(key, base.stats[i], p.stats[i]));
                row('BST', bst(base), bst(p));
                for (const k of ['main', 'hidden', 'growth']) row(fields[k], desc(k, base[k]), desc(k, p[k]));
                row('Passive', '—', label(r) || '—');
                if (r.patch.evo) row('Evolution', desc('evo', base.evo), desc('evo', p.evo));
                box.append(
                    table,
                    note('USUM uses a Gen VII snapshot from PokéAPI. Green marks a project change.'),
                );
            } else {
                const card = make('article'),
                    line = make('div', null, 'mv-split');
                line.append(make('h3', p.types.join(' / ')), make('b', 'BST ' + bst(p)));
                const block = make('div', null, 'mv-grid');
                p.stats.forEach((v, i) => {
                    const cell = make('div');
                    cell.append(make('small', statNames[i]), make('b', v));
                    block.append(cell);
                });
                card.append(line, block);
                for (const [k, name] of [
                    ['main', 'Main'],
                    ['hidden', 'Hidden'],
                    ['growth', 'Growth'],
                ]) {
                    const section = make('div', null, 'mv-pair');
                    section.append(make('small', name), make('span', desc(k, p[k])));
                    card.append(section);
                }
                box.append(card);
                const passive = make('article');
                passive.append(make('small', 'FIXED PASSIVE'));
                if (r.byMain) {
                    const select = make('select');
                    select.setAttribute('aria-label', 'Main ability');
                    const active = make('b');
                    for (const option of [...p.main, p.hidden].filter(Boolean))
                        select.append(make('option', option));
                    select.onchange = () => {
                        active.textContent = r.byMain[select.value];
                    };
                    select.onchange();
                    passive.append(select, active);
                } else passive.append(make('b', label(r) || 'None assigned'));
                if (r.effect) passive.append(make('p', r.effect));
                box.append(passive);
                if (r.note) box.append(note(r.note));
            }
            if (r.review) box.append(make('p', r.review, 'mv-review'));
            const before = rows.flatMap((x) =>
                resolved(x)
                    .evo.filter(([n]) => n === r.form)
                    .map(([, how]) => [x.form, how]),
            );
            for (const [direction, links] of [
                ['Evolves from', before],
                ['Evolves into', p.evo],
            ]) {
                if (!links.length) continue;
                box.append(make('h3', direction));
                for (const [name, rule] of links) {
                    const btn = button(
                        '',
                        () =>
                            profile(
                                rows.find((x) => x.form === name),
                                offset,
                            ),
                        'mv-evolve',
                    );
                    btn.append(make('strong', name + '  ›'), make('small', rule));
                    box.append(btn);
                }
            }
            box.append(button('Open PokéAPI learnset', () => select('canon', r.slug), 'mv-quiet'));
            const foot = make('details');
            foot.append(
                make('summary', 'Sources'),
                note('USUM reference · PokéAPI · ' + r.slug),
                note(
                    'UBS/UFM 2.2 · ' +
                        (r.sources.length
                            ? 'World Info UID ' + r.sources.join(', ')
                            : 'No separate override in this pack.'),
                ),
            );
            box.append(foot);
        }
        draw(false);
        return r.passives.length ? summary([r]) : '';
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
                if (file.size > 500000)
                    throw Error('Choose the Alola database pack. Use Check lorebook for World Info.');
                const next = validate(JSON.parse(await file.text()));
                if (next.schema === 2) {
                    const indexed = new Set((await catalog()).map((x) => x.slug));
                    if (next.records.some((x) => !indexed.has(x.slug)))
                        throw Error('Unrecognized PokéAPI form in pack.');
                }
                if (next.schema === 1 && ctx().accountStorage.getItem(packKey))
                    throw Error('The full Dex is active. Remove it before importing a 0.2 pack.');
                if (!current(id)) return;
                const key = next.schema === 1 ? legacyKey : packKey;
                if (
                    ctx().accountStorage.getItem(key) &&
                    !confirm('Replace the saved pack with ' + next.records.length + ' forms?')
                )
                    return;
                ctx().accountStorage.setItem(key, JSON.stringify(next));
                local = null;
                select('alola');
            } catch (e) {
                msg.textContent = e.message;
            }
        };
        body.append(
            make('h3', 'UBS/UFM database'),
            note(
                count
                    ? count +
                          ' forms saved to this ST account. ' +
                          (count === 220 ? 'Passive pack · 0.2' : 'Full Alola pack · 0.3')
                    : 'Select the Alola 0.3 JSON from Files. It saves to this ST account.',
            ),
            input,
            button(
                count === 220 ? 'Upgrade to 0.3' : count ? 'Replace pack' : 'Import Alola pack',
                () => input.click(),
                'mv-action',
            ),
            msg,
        );
        if (count)
            body.append(
                button(
                    'Remove pack',
                    () => {
                        if (confirm('Remove the Alola pack from this ST account?')) {
                            ctx().accountStorage.removeItem(
                                ctx().accountStorage.getItem(packKey) ? packKey : legacyKey,
                            );
                            local = null;
                            storage();
                        }
                    },
                    'mv-quiet',
                ),
            );

        if (count > 220) {
            if (ctx().accountStorage.getItem(legacyKey))
                body.append(note('Your 0.2 pack is preserved. Removing the 0.3 pack restores it.'));
            const fileInput = make('input');
            fileInput.type = 'file';
            fileInput.accept = '.json,application/json';
            fileInput.hidden = true;
            const info = note(
                'Optional local check of the 218 passive headers against UBS/UFM Base 2.2. The book stays on your device.',
            );
            fileInput.onchange = async () => {
                const f = fileInput.files?.[0];
                fileInput.value = '';
                if (!f) return;
                try {
                    if (f.size > 12000000) throw Error('File too large for this check.');
                    const issues = auditBook(JSON.parse(await f.text()), project());
                    info.textContent = issues.length
                        ? issues.length + ' issues · ' + issues.slice(0, 5).join(' / ')
                        : 'All 218 passive headers match. Stats, effects and other content were not checked.';
                } catch (e) {
                    info.textContent = e.message;
                }
            };
            body.append(
                fileInput,
                button('Check lorebook', () => fileInput.click(), 'mv-quiet'),
                info,
            );
        }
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
                'Search runs locally. Opening a live canon record sends its form name to pokeapi.co. The extension never reads chat history.',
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
                        note('Load your Alola database pack from Files.'),
                        button('Open storage', () => select('saved'), 'mv-quiet'),
                    );
                    if (!ctx().accountStorage.getItem(packKey) && !ctx().accountStorage.getItem(legacyKey))
                        body.append(card);
                    else {
                        card.replaceChildren(
                            make('h3', 'Alola pack ready'),
                            note('Browse the imported UBS/UFM records.'),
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
        const campaign = project().find((x) => x.slug === data.slug);
        if (campaign) body.append(button('View UBS/UFM', () => select('alola', campaign.form), 'mv-action'));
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
            else alola(true);
        }
        e.stopPropagation();
    };
    return select(tab, term, filter);
}

const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = ctx();
for (const [name, help] of Object.entries({
    mve: 'Open the Alola Dex or look up an Alola form.',
    mvalola: 'Return a compact UBS/UFM profile without opening a panel.',
    mvcanon: 'PokéAPI stats and USUM moves for a form or ID.',
    mvdata: 'Return a compact PokéAPI line to STscript without opening a panel.',
    mvdex: 'Browse the imported Alola database.',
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
                    if (name === 'mvalola' || name === 'mvget') {
                        const matches = matchAlola(pack(), q, 'form');
                        if (name === 'mvalola')
                            return matches.length === 1 && matches[0].base ? alolaLine(matches[0]) : '';
                        return summary(matches.filter((r) => r.passives.length));
                    }
                    if (name === 'mvdata') {
                        const form = exact(await catalog(), q);
                        return form ? reference((await loadForm(form)).data) : '';
                    }
                    if (
                        name === 'mve' &&
                        !ctx().accountStorage.getItem(packKey) &&
                        !ctx().accountStorage.getItem(legacyKey)
                    )
                        return (await show('canon', q)) ?? '';
                    if (name === 'mvcanon') return (await show('canon', q)) ?? '';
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
    btn.onclick = () =>
        show(
            ctx().accountStorage.getItem(packKey) || ctx().accountStorage.getItem(legacyKey)
                ? 'alola'
                : 'canon',
        );
    btn.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') btn.click();
    };
    menu.append(btn);
}
mount();
ctx().eventSource.on(ctx().event_types.APP_READY, mount);
