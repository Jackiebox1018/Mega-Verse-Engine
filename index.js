import { abilityOptions, synergy, analyzeMove } from './synergy.js';
import { resolveRedux, groupLearnset } from './learnsets.js';
import { build, clear, settings, scope, registry, install, maxTokens } from './context.js';
import {
    clean,
    habitats,
    habitatLine,
    coreForm,
    groups,
    findSpecial,
    specialLine,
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
    validateAbilities,
    resolveAbility,
    findAbilities,
    abilityLine,
    validateMoves,
    mergeMoves,
    findMoves,
    moveLine,
    moveInteractions,
    moveConditions,
    bundledMoveCatalog,
} from './dex.js';
import { cachedIds, loadForm, loadMove, warmMoveCache, getCachedMoves, clearCache, getMoveCatalog, loadMoveCatalog } from './storage.js';

const ctx = () => globalThis.SillyTavern.getContext();
const legacyKey = 'MVE.Alola.1',
    previousKey = 'MVE.Alola.2',
    fourKey = 'MVE.Alola.4',
    oldKey = 'MVE.Alola.41',
    packKey = 'MVE.Alola.5',
    abilityKey = 'MVE.Abilities.6',
    moveKey = 'MVE.Moves.6';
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
const activeKey = () =>
    [packKey, oldKey, fourKey, previousKey, legacyKey].find((k) => ctx().accountStorage.getItem(k));
let cachedPack, cachedText;
function database() {
    const key = activeKey();
    if (!key) return null;
    const raw = ctx().accountStorage.getItem(key);
    if (cachedText !== raw) {
        cachedPack = validate(JSON.parse(raw));
        cachedText = raw;
    }
    return cachedPack;
}
let cachedAb, cachedAbText;
function abilities() {
    const raw = ctx().accountStorage.getItem(abilityKey);
    if (!raw) return null;
    if (cachedAbText !== raw) {
        cachedAb = validateAbilities(JSON.parse(raw));
        cachedAbText = raw;
    }
    return cachedAb;
}
let cachedMv, cachedMvText;
function moveRegistry() {
    const raw = ctx().accountStorage.getItem(moveKey);
    if (!raw) return null;
    if (cachedMvText !== raw) {
        cachedMv = validateMoves(JSON.parse(raw));
        cachedMvText = raw;
    }
    return cachedMv;
}
const pack = () => database()?.records ?? [];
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

function typePills(types) {
    const list = Array.isArray(types) ? types : String(types || '').split('/');
    const wrap = make('span', null, 'mv-types');
    for (const raw of list) {
        const name = raw.trim();
        if (!name) continue;
        const pill = make('span', name, 'mv-type');
        pill.dataset.type = name.toLowerCase();
        wrap.append(pill);
    }
    return wrap;
}

function statBars(values) {
    const wrap = make('div', null, 'mv-stats');
    values.forEach((v, i) => {
        const row = make('div', null, 'mv-stat-row');
        const track = make('div', null, 'mv-bar');
        const tier =
            v >= 130 ? 't-max' : v >= 100 ? 't-high' : v >= 75 ? 't-good' : v >= 50 ? 't-mid' : 't-low';
        const fill = make('span', null, 'mv-fill ' + tier);
        fill.style.width = Math.min(100, Math.round((v / 180) * 100)) + '%';
        track.append(fill);
        row.append(make('small', statNames[i]), make('b', v), track);
        wrap.append(row);
    });
    return wrap;
}

function show(tab = 'alola', term = '', filter = 'search') {
    dialog?.close();
    const box = (dialog = make('dialog', null, 'mve02'));
    box.setAttribute('aria-label', 'Mega-Verse Engine');
    const head = make('header'),
        brand = make('div', null, 'mv-brand'),
        orb = make('span', null, 'mv-orb'),
        titles = make('div');
    orb.setAttribute('aria-hidden', 'true');
    titles.append(make('small', 'ROTOM-DEX \u00b7 MVE 0.9.5'), make('h2', 'Mega-Verse Dex'));
    brand.append(orb, titles);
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
    const fail = (e) => {
        start(note(e.message));
        return '';
    };
    const modes = [
        ['alola', 'UBS/UFM'],
        ['forms', 'Forms'],
        ['canon', 'Pok\u00e9API'],
        ['context', 'Context'],
        ['saved', 'Storage'],
    ];
    let mode = 'All',
        abFilter = 'All',
        mvFilter = 'All',
        sort = 'Dex',
        local;
    const project = () => (local ??= pack());

    function abilityLinks(rawText, onReturn) {
        const reg = abilities();
        if (!reg || !rawText || rawText === 'None' || rawText === 'Pending') return make('span', rawText || 'None');
        const parts = Array.isArray(rawText)
            ? rawText
            : String(rawText).split(/\s*\/\s*|\s+or\s+|\s*,\s*/i);
        const wrap = make('span', null, 'mv-ab-wrap');
        for (const part of parts) {
            const labelText = part.trim();
            if (!labelText) continue;
            const hit = resolveAbility(reg, labelText);
            if (hit) {
                wrap.append(button(labelText, () => abilityCard(hit, onReturn), 'mv-ab-link'));
            } else {
                wrap.append(make('span', labelText));
            }
        }
        return wrap;
    }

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
        search.hidden = tab === 'saved' || tab === 'context';
        search.placeholder =
            tab === 'forms'
                ? 'Name, ability, stone or UID'
                : tab === 'canon'
                  ? 'Name, form or Pok\u00e9API ID'
                  : 'Search forms or passives';
        search.setAttribute('aria-label', search.placeholder);
        search.value = value;
        if (tab === 'forms') {
            category = 'All';
            access = 'Any';
            expanded = !!value;
            return forms(!!value);
        }
        if (tab === 'context') return contextPanel();
        if (tab === 'saved') return storage();
        if (tab === 'alola') {
            mode = kind === 'abilities' ? 'Abilities' : kind === 'moves' ? 'Moves' : 'All';
            if (mode === 'Abilities') return abilityList(Boolean(value));
            if (mode === 'Moves') return moveList(Boolean(value));
            return alola(true);
        }
        return browse(Boolean(value));
    }

    function moveList(openExact = false, offset = 0) {
        let reg = null;
        try {
            reg = moveRegistry();
        } catch (e) {
            return fail(e);
        }
        search.hidden = false;
        search.placeholder = 'Move name, type, tag or effect';
        search.setAttribute('aria-label', search.placeholder);
        const q = search.value.trim();
        const cached = getCachedMoves();
        const indexed = [...bundledMoveCatalog, ...getMoveCatalog(), ...cached];
        const map = mergeMoves(reg, indexed);
        if (openExact && q && map.has(clean(q))) {
            const hit = map.get(clean(q));
            return hit.catalogOnly && !hit.effect ? openMoveByName(hit.slug, () => moveList(false, offset)) : moveCard(hit, () => moveList(false, offset));
        }
        const found = findMoves(reg, indexed, q, mvFilter);
        const catalogView = start();
        const topChips = make('div', null, 'mv-chips');
        topChips.append(
            button('\u2039 UBS/UFM Dex', () => {
                mode = 'All';
                alola();
            }, 'mv-quiet'),
        );
        for (const key of ['All', 'Original', 'Modified', 'Tagged', 'Canon']) {
            const b = button(
                key,
                () => {
                    mvFilter = key;
                    moveList();
                },
                mvFilter === key ? 'mv-action' : '',
            );
            b.setAttribute('aria-pressed', String(mvFilter === key));
            topChips.append(b);
        }
        body.append(topChips);
        if (!getMoveCatalog().length) body.append(button("Refresh names from PokéAPI", async () => {
            try { await loadMoveCatalog(); if (mode === "Moves" && current(catalogView)) moveList(); } catch (e) { if (mode === "Moves" && current(catalogView)) body.append(note(e.message)); }
        }, "mv-action"));
        body.append(
            make(
                'small',
                found.length +
                    ' moves \u00b7 ' +
                    (reg ? 'Registry ' + reg.version : 'No Move Registry') +
                    ' \u00b7 ' +
                    cached.length +
                    ' cached details · ' + bundledMoveCatalog.length + ' bundled IDs (1–742; not USUM-only)',
            ),
        );
        if (q && !map.has(clean(q))) {
            body.append(
                button(
                    'Look up \u201c' + q + '\u201d on Pok\u00e9API (Gen VII ID range 1\u2013742)',
                    () => openMoveByName(q, () => moveList(false, offset)),
                    'mv-action',
                ),
            );
        }
        if (!found.length) {
            body.append(note('No local moves match. Import MVE_0_7_6_Move_Registry.json or search Pok\u00e9API above.'));
        }
        const list = make('div', null, 'mv-list');
        for (const m of found) {
            const b = button('', () => { const pos = body.scrollTop; const back = () => moveList(false, pos); return m.catalogOnly && !m.effect ? openMoveByName(m.slug, back) : moveCard(m, back); }, 'mv-special');
            const left = make('span', m.name);
            const bp = m.power ? m.power + ' BP' : m.category;
            const acc = m.accuracy ? m.accuracy + '%' : '\u2014';
            left.append(make('small', m.catalogOnly && !m.effect ? 'Tap to load details' : (m.category || 'Unknown') + ' · ' + (bp || '—') + ' · ' + acc));
            b.append(left, typePills([m.type || ""]), make('span', '\u203a', 'mv-go'));
            list.append(b);
        }
        body.append(list);
        body.scrollTop = offset;
        return '';
    }

    async function openMoveByName(name, onBack) {
        const reg = moveRegistry();
        const map = mergeMoves(reg, getCachedMoves());
        const hit = map.get(clean(name));
        if (hit && !hit.catalogOnly) return moveCard(hit, onBack);
        const id = start(
            button('\u2039 Back', onBack || (() => moveList()), 'mv-quiet'),
            note('Looking up ' + name + ' in Pok\u00e9API\u2026'),
        );
        try {
            const { data } = await loadMove(name);
            if (current(id)) moveCard(mergeMoves(reg, [data]).get(clean(data.name)) || data, onBack);
        } catch (e) {
            if (current(id)) {
                body.replaceChildren(
                    button('\u2039 Back', onBack || (() => moveList()), 'mv-quiet'),
                    note(e.message),
                );
            }
        }
    }

    function moveCard(m, onBack) {
        search.blur();
        search.hidden = true;
        const top = make('div', null, 'mv-split');
        top.append(
            button('\u2039 Back', onBack || (() => moveList()), 'mv-quiet'),
            make('small', typeof m.id === 'number' ? 'MOVE #' + m.id : (m.id || 'MVE MOVE')),
        );
        const card = make('article');
        const headRow = make('div', null, 'mv-split');
        const badgeText =
            m.classification === 'mega-verse-original'
                ? 'ORIGINAL'
                : m.classification === 'official-modified'
                  ? 'MODIFIED'
                  : 'USUM CANON';
        headRow.append(typePills([m.type || ""]), make('span', badgeText, 'mv-badge ' + (m.classification || '')));
        card.append(headRow);
        const tags = new Set(m.tags || []);
        const status = clean(m.category) === 'status';
        const z = tags.has('z-move');
        const ohko = tags.has('ohko');
        const info = moveConditions(m);
        const power = info.fixed ? 'Fixed' : info.variable ? 'Variable' : status ? 'N/A' : ohko ? 'OHKO' : m.power != null && m.power > 0 ? String(m.power) : z ? 'Variable' : '—';
        const accuracy = m.accuracy > 0 ? m.accuracy + '%' : status && tags.has('accuracy-bypass') ? 'No check' : z || tags.has('accuracy-bypass') ? 'Never misses' : '—';
        const stats = make('div', null, 'mv-move-stats');
        for (const [label, value] of [['Power', power], ['Accuracy', accuracy], ['PP', m.pp ?? '—']]) {
            const cell = make('div'); cell.append(make('small', label), make('strong', String(value))); stats.append(cell);
        }
        card.append(make('p', (m.category || 'Unknown category') + (m.priority ? ' · Priority ' + (m.priority > 0 ? '+' : '') + m.priority : '')), stats);
        if (m.effect) card.append(make('p', m.effect));
        for (const value of [info.fixed,info.variable,info.field]) if (value) card.append(note(value));
        if (info.secondary) card.append(note('Secondary effect: '+info.secondary[0]+'% '+info.secondary[1]+'.'));
        const families = ['contact','ball-bomb','pulse','multihit','fixed-multihit','powder','dance','wind','recoil','draining','drain','healing','slicing','horn','piercing','drilling','ohko','sound','biting','punching','z-move','charging','recharge'];
        const names = {'ball-bomb':'Ball / Bomb','ohko':'OHKO','z-move':'Z-Move','fixed-multihit':'Fixed multihit'};
        const chips = make('div', null, 'mv-move-chips');
        for (const tag of families.filter(t => tags.has(t))) chips.append(make('span', names[tag] || tag[0].toUpperCase() + tag.slice(1)));
        if (chips.childElementCount) card.append(make('h3', 'Move classifications'), chips);
        if (z && !status) card.append(note('Damaging Z-Moves bypass normal accuracy checks and deal 25% damage through standard protection.'));
        start(top, make('h2', m.name), card);
        if (m.note) body.append(note(m.note));
        const interactions = moveInteractions(m, abilities());
        if (interactions.length) {
            const panel = make('article');
            panel.append(make('h3', 'Potential ability interactions'), note('Conditional on active abilities and battle state. Independent offensive bonuses add under Offense Rule.'));
            for (const role of [...new Set(interactions.map(r => r.role))]) {
                panel.append(make('h4', role));
                for (const row of interactions.filter(r => r.role === role)) {
                    const line = make('div', null, 'mv-move-interaction');
                    line.append(make('strong', row.name), make('p', row.effect));
                    if (row.definition) { const detail = make('details'); detail.append(make('summary','Ability definition'), make('p',row.definition)); line.append(detail); }
                    panel.append(line);
                }
            }
            body.append(panel);
        }
        const advanced = make('details', null, 'mv-move-advanced');
        advanced.append(make('summary', 'Advanced mechanical data'));
        const flags = {'protect':'Blocked by standard protection','mirror':'Copyable by Mirror Move','metronome':'Callable by Metronome','distance':'Long-range targeting','reflectable':'Reflectable by Magic Coat / Magic Bounce','snatch':'Stealable by Snatch','accuracy-bypass':'No normal accuracy check'};
        advanced.append(make('p','Priority: ' + (m.priority ?? 'Unknown')), make('p','All recorded tags: ' + ([...tags].join(', ') || 'None recorded')));
        for (const tag of tags) if (flags[tag]) advanced.append(make('p', flags[tag]));
        advanced.append(make('p','Classification source: ' + (m.classificationSource || 'Unclassified')));
        if (m.classificationSource === 'modern-source-extracted') advanced.append(note('Modern Showdown metadata; historical Gen VII differences not fully audited.'));
        body.append(advanced);
        return moveLine(m);
    }

    function abilityList(openExact = false, offset = 0) {
        let reg;
        try {
            reg = abilities();
        } catch (e) {
            return fail(e);
        }
        if (!reg) {
            start(
                make('h3', 'Ability Registry'),
                note('Import MVE_0_6_1_Ability_Registry.json in Storage to browse and auto-inject ability definitions.'),
                button('Open storage', () => select('saved'), 'mv-action'),
            );
            return '';
        }
        search.hidden = false;
        search.placeholder = 'Ability name, effect or holder';
        search.setAttribute('aria-label', search.placeholder);
        const q = search.value.trim();
        if (openExact && q) {
            const direct = resolveAbility(reg, q);
            if (direct) return abilityCard(direct, () => abilityList(false, offset));
        }
        const found = findAbilities(reg, q, abFilter);
        start();
        const topChips = make('div', null, 'mv-chips');
        topChips.append(
            button('\u2039 UBS/UFM Dex', () => {
                mode = 'All';
                alola();
            }, 'mv-quiet'),
        );
        for (const key of ['All', 'Original', 'Modified', 'Official', 'Review']) {
            const b = button(
                key,
                () => {
                    abFilter = key;
                    abilityList();
                },
                abFilter === key ? 'mv-action' : '',
            );
            b.setAttribute('aria-pressed', String(abFilter === key));
            topChips.append(b);
        }
        body.append(topChips);
        if (reg.global_rules?.length) {
            const rules = make('details');
            rules.append(make('summary', 'Global Ability Rules (' + reg.global_rules.length + ')'));
            for (const rule of reg.global_rules) rules.append(note(rule));
            body.append(rules);
        }
        body.append(make('small', found.length + ' abilities \u00b7 Registry ' + reg.version));
        if (!found.length) body.append(note('No matching abilities. Try All or a shorter search.'));
        const list = make('div', null, 'mv-list');
        for (const a of found) {
            const b = button('', () => abilityCard(a, () => abilityList(false, body.scrollTop)), 'mv-special');
            const left = make('span', a.name);
            const snippet = a.replacement
                ? 'Replaced by ' + a.replacement
                : a.definition
                  ? a.definition.slice(0, 88) + (a.definition.length > 88 ? '\u2026' : '')
                  : 'Standard Gen VII baseline';
            left.append(make('small', snippet));
            const badgeText =
                a.classification === 'mega-verse-original'
                    ? 'ORIGINAL'
                    : a.classification === 'official-modified'
                      ? 'MODIFIED'
                      : a.classification === 'retired-migration-only'
                        ? 'RETIRED'
                        : 'CANON';
            const badge = make('span', badgeText, 'mv-badge ' + a.classification);
            b.append(left, badge, make('span', '\u203a', 'mv-go'));
            list.append(b);
        }
        body.append(list);
        body.scrollTop = offset;
        return '';
    }

    function abilityCard(a, onBack) {
        search.blur();
        search.hidden = true;
        const top = make('div', null, 'mv-split');
        top.append(
            button('\u2039 Back', onBack || (() => abilityList()), 'mv-quiet'),
            make('small', (a.id || 'ABILITY').toUpperCase()),
        );
        const card = make('article');
        const headRow = make('div', null, 'mv-split');
        const badgeText =
            a.classification === 'mega-verse-original'
                ? 'MEGA-VERSE ORIGINAL'
                : a.classification === 'official-modified'
                  ? 'OFFICIAL MODIFIED'
                  : a.classification === 'retired-migration-only'
                    ? 'RETIRED'
                    : 'GEN VII BASELINE';
        headRow.append(
            make('span', badgeText, 'mv-badge ' + a.classification),
            make('small', a.implementation_status || ''),
        );
        card.append(headRow);
        if (a.replacement) {
            card.append(make('b', 'Replaced by ' + a.replacement));
        } else {
            card.append(make('p', a.definition || 'Uses standard Generation VII mechanics with no Mega-Verse override.'));
        }
        if (a.definition_source) card.append(note('Source \u00b7 ' + a.definition_source));
        start(top, make('h2', a.name), card);

        const dist = a.current_distribution || [];
        if (dist.length) {
            body.append(make('h3', 'Current Distribution (' + dist.length + ')'));
            const list = make('div', null, 'mv-list');
            const rows = project();
            const specials = database()?.special ?? [];
            for (const d of dist) {
                const ord = rows.find((x) => x.form === d.form);
                const sp = specials.find((x) => x.form === d.form);
                const btn = button(
                    '',
                    () => {
                        if (ord) profile(ord, 0);
                        else if (sp) formCard(sp, 0);
                    },
                    'mv-special',
                );
                const left = make('span', d.form);
                left.append(make('small', d.slot.toUpperCase()));
                btn.append(left, make('span', ord || sp ? '\u203a' : '', 'mv-go'));
                list.append(btn);
            }
            body.append(list);
        } else {
            body.append(note('No active Alola distribution recorded.'));
        }
        return abilityLine(a);
    }

    function alola(openExact = false, offset = 0) {
        if (mode === 'Abilities') return abilityList(openExact, offset);
        if (mode === 'Moves') return moveList(openExact, offset);
        let rows;
        try {
            rows = project();
        } catch (e) {
            return fail(e);
        }
        if (!rows.length) {
            start(
                make('h3', 'Add your Alola Dex'),
                note('Choose the UBS/UFM Alola JSON in Storage. Your old 0.2 passive pack also works.'),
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
            ...(rows.some((r) => r.review || r.proposal) ? { Review: (r) => !!r.review || !!r.proposal } : {}),
        };
        if (rows.some((r) => r.habitat)) options.Habitats = (r) => !!r.habitat;
        if (!full || !options[mode]) mode = 'All';
        if (mode === 'Habitats') {
            search.placeholder = 'Pok\u00e9mon, island or route';
            search.setAttribute('aria-label', search.placeholder);
            const sites = habitats(rows, q);
            found = sites.map((h) => rows.find((r) => r.habitat === h));
        }
        found = found.filter(options[mode]);
        if (mode !== 'Habitats' && (!q || !best.length))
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
            if (abilities()) {
                const abBtn = button('Abilities', () => {
                    mode = 'Abilities';
                    search.value = '';
                    abilityList();
                });
                abBtn.setAttribute('aria-pressed', 'false');
                controls.append(abBtn);
            }
            const mvBtn = button('Moves', () => {
                mode = 'Moves';
                search.value = '';
                moveList();
            });
            mvBtn.setAttribute('aria-pressed', 'false');
            controls.append(mvBtn);
            body.append(controls);
        } else
            body.append(
                note('0.2 passive view. Import the 0.5/0.6 pack to add stats, evolutions and comparisons.'),
            );
        const line = make('div', null, 'mv-split');
        line.append(
            make(
                'small',
                mode === 'Habitats'
                    ? found.length + ' / 28 habitats \u00b7 Both versions \u00b7 Day and night'
                    : found.length +
                          ' / ' +
                          rows.length +
                          ' forms' +
                          (filter === 'holders' ? ' \u00b7 Passive only' : ''),
            ),
        );
        if (full && mode !== 'Habitats')
            line.append(
                button(
                    sort === 'Dex' ? 'Sort A\u2013Z' : 'Sort by #',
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
                    ? '\u2192 ' + p.evo[0][0]
                    : p.evo?.length > 1
                      ? p.evo.length + ' branches'
                      : 'No active passive';
            if (mode === 'Habitats') {
                const h = row.habitat;
                info.append(
                    make('strong', h.mon + ' \u00b7 ' + h.place),
                    make('small', h.method + ' \u00b7 Lv' + h.level),
                );
            } else if (mode === 'Review' && row.proposal)
                info.append(
                    make('strong', row.form),
                    make('small', 'Proposed \u00b7 ' + row.proposal.split(' \u00b7 ')[0]),
                );
            else info.append(make('strong', row.form), make('small', sub || stage, sub ? '' : 'mv-stage'));
            const num = make(
                'span',
                mode === 'Habitats'
                    ? '5%'
                    : row.number
                      ? '#' + String(row.number).padStart(3, '0')
                      : full
                        ? 'EX'
                        : '',
                'mv-num',
            );
            b.append(num, info);
            if (mode === 'Habitats') b.classList.add('mv-site');
            else if (full) b.append(typePills(p.types));
            b.append(make('span', row.review ? '!' : '\u203a', row.review ? 'mv-warn' : 'mv-go'));
            list.append(b);
        }
        body.append(list);
        body.scrollTop = offset;
        return q ? summary(found.filter((r) => r.passives.length)) : '';
    }
    function synergyPanel(rows, main, passive, byMain, back, stats, types) {
        const panel = make('article');
        panel.append(make('h3', 'Pokémon-specific synergy'), note('Select an ability and a source-listed move. Conditional effects are not assumed active; unsupported interactions are not ruled out.'));
        const choices = abilityOptions(main), select = make('select'), move = make('select'), result = make('div');
        select.setAttribute('aria-label','Active main ability'); move.setAttribute('aria-label','Move');
        for (const n of choices.length ? choices : ['']) { const o=make('option',n||'Unresolved');o.value=n;select.append(o); }
        const names=[...new Set(rows.map(r=>r.name))].sort((a,b)=>a.localeCompare(b));
        for(const n of names){const o=make('option',n);o.value=n;move.append(o);}
        const run=button('Evaluate selected move',async()=>{
            run.disabled=true; result.replaceChildren(note('Resolving move data…'));
            const selected=select.value, name=move.value, fixed=byMain?byMain[selected]:passive;
            try {
                const reg=moveRegistry(), ar=abilities();
                if(!ar||!reg) throw Error('Import the current ability and move registries first.');
                let m=mergeMoves(reg,getCachedMoves()).get(clean(name));
                if(!m||m.catalogOnly||!m.category||m.category==='Unresolved') {const {data}=await loadMove(name);m=mergeMoves(reg,[data]).get(clean(data.name))||data;}
                const x=synergy(m,selected,fixed,ar);
                result.replaceChildren(make('h3',m.name),note('Active main: '+(selected||'Unresolved')+' · Passive: '+(abilityOptions(fixed).join(' / ')||'None listed')));
                for(const r of x.rows)result.append(make('b',r.name),note(r.effect));
                for(const n of x.notes)result.append(note(n));
                if(x.bonuses.length&&x.multiplier!==null)result.append(make('b','Offense Rule eligible bonus preview: ×'+x.multiplier.toFixed(2)),note(x.bonuses.map(b=>b.name+' ×'+b.value).join(' + ')+'; excludes STAB, target, critical hits and other conditions.'));
                if(x.unknown.length)result.append(note('Unresolved ability definitions: '+x.unknown.join(', ')));
                if(!x.rows.length&&!x.notes.length)result.append(note('No supported interaction detected; not proof of no synergy.'));
                result.append(button('Open move details',()=>openMoveByName(name,back),'mv-quiet'));
            }catch(e){result.replaceChildren(note(e.message));}finally{run.disabled=false;}
        },'mv-action');
        if(!names.length){panel.append(note('No source-listed moves available.'));return panel;}
        panel.append(make('small','Active main ability'),select,make('small','Source-listed move'),move,run,result);
        const bulk=make('div'), progress=make('p'), output=make('div');
        let cancelled=false;
        const stop=button('Stop analysis',()=>{cancelled=true;stop.disabled=true;},'mv-quiet');
        stop.disabled=true;
        const all=button('Analyze entire source-listed movepool',async()=>{
            all.disabled=true; stop.disabled=false; cancelled=false; select.disabled=true;
            output.replaceChildren(); const selected=select.value, fixed=byMain?byMain[selected]:passive;
            const groups=new Map(), failures=[]; let done=0, cursor=0;
            try {
                const reg=moveRegistry(), ar=abilities();
                if(!ar||!reg) throw Error('Import current ability and move registries first.');
                const cached=mergeMoves(reg,getCachedMoves());
                const worker=async()=>{
                    while(!cancelled && cursor<names.length && panel.isConnected){
                        const name=names[cursor++];
                        try {
                            let m=cached.get(clean(name));
                            if(!m||m.catalogOnly||!m.category||m.category==='Unresolved'){
                                const {data}=await loadMove(name); m=mergeMoves(reg,[data]).get(clean(data.name))||data;
                            }
                            const x=analyzeMove(m,selected,fixed,ar,stats,types);
                            for(const g of x.groups){if(!groups.has(g))groups.set(g,[]);groups.get(g).push({name,m,x});}
                        }catch(e){failures.push(name+': '+e.message);}
                        done++;progress.textContent=`Resolved ${done-failures.length} / ${names.length} · ${failures.length} unavailable · ${done} attempted`;
                    }
                };
                progress.textContent='Resolving moves (cached first; up to three concurrent requests)…';
                await Promise.all([worker(),worker(),worker()]);
                output.append(note((cancelled?'Stopped. ':'')+'Main: '+(selected||'Unresolved')+' · Passive: '+(abilityOptions(fixed).join(' / ')||'None listed')+'. Categories overlap; base-stat comparison is a heuristic, not a moveset recommendation.'));
                for(const [g,entries] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
                    const section=make('details');section.append(make('summary',g+' · '+entries.length));
                    for(const {name,m,x} of entries.sort((a,b)=>a.name.localeCompare(b.name))){
                        const row=button(name,()=>openMoveByName(name,back),'mv-row mv-move');
                        section.append(row,note([m.type,m.category,x.bonuses.length&&x.multiplier!==null?'Offense Rule ×'+x.multiplier.toFixed(2):'',...x.rows.map(r=>r.name+': '+r.effect),...x.notes,...x.unknown.map(n=>'Unresolved ability: '+n)].filter(Boolean).join(' · ')));
                    }
                    output.append(section);
                }
                if(failures.length){const section=make('details');section.append(make('summary','Unavailable moves · '+failures.length));for(const f of failures)section.append(note(f));output.append(section);}
            }catch(e){output.append(note(e.message));}finally{all.disabled=false;stop.disabled=true;select.disabled=false;}
        },'mv-action');
        bulk.append(make('h3','Complete movepool analysis'),note('Analyzes unique source-listed moves, including utility. Uncached moves require PokéAPI; incomplete results are reported.'),all,stop,progress,output);panel.append(bulk);

        return panel;
    }
    function learnsetRows(host, rows, back) {
        for (const [method, entries] of groupLearnset(rows)) {
            const wrap = make('details');
            wrap.open = method === 'level-up';
            wrap.append(make('summary', title(method) + ' · ' + entries.length));
            for (const m of entries) {
                const row = button('', () => openMoveByName(m.name, back), 'mv-row mv-move');
                row.append(make('span', m.name));
                if (method === 'level-up') row.append(make('small', m.level ? 'Lv. ' + m.level : 'Evolution / reminder (verify)'));
                wrap.append(row);
            }
            host.append(wrap);
        }
    }
    function reduxLearnset(r, back) {
        const panel = make('article');
        panel.append(make('h3', 'Redux learnset · V1.5'));
        const entry = resolveRedux(r.form);
        if (!entry) panel.append(note('No structured approved learnset available. Canonical inheritance disabled.'));
        else {
            panel.append(note((entry.inherited ? 'Pre-Mega reference. ' : '') + 'Approved source-listed moves only; acquisition and inherited permissions may require further audit.'));
            learnsetRows(panel, entry.rows, back);
            panel.append(synergyPanel(entry.rows, r.main, r.passive, null, back, r.stats, r.types));
            if (entry.proposed.length) panel.append(note('Proposed egg / inherited moves (not confirmed): ' + entry.proposed.join(', ')));
            panel.append(note(entry.restrictions), note('Redux V1.5 source UID ' + entry.sourceUid));
        }
        return panel;
    }
    function campaignLearnset(r, back) {
        const panel = make('article');
        panel.append(make('h3', 'Campaign learnset reference'));
        const b = button('Load USUM baseline', async () => {
            b.disabled = true;
            try {
                const form = (await catalog()).find(x => x.slug === r.slug);
                if (!form) throw Error('No exact canonical form.');
                const {data, source} = await loadForm(form);
                panel.replaceChildren(make('h3', 'USUM baseline · ' + source), note('Canonical acquisition only. Campaign additions, removals and signature permissions are not fully audited.'));
                if (!data.moves.length) panel.append(note('No exact USUM learnset available.'));
                learnsetRows(panel, data.moves, back);
                const p=resolved(r);
                panel.append(synergyPanel(data.moves, [...p.main,p.hidden].filter(Boolean), r.passives, r.byMain, back, p.stats, p.types));
            } catch(e) { panel.append(note(e.message)); b.disabled = false; }
        }, 'mv-action');
        panel.append(b);
        return panel;
    }
    function profile(r, offset) {
        search.blur();
        search.hidden = true;
        const rows = project(),
            top = make('div', null, 'mv-split');
        top.append(
            button('\u2039 Results', () => alola(false, offset), 'mv-quiet'),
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
        const returnHere = () => profile(r, offset);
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
                function row(k, a, b, numeric = false) {
                    const tr = make('tr');
                    const tdB = make('td', String(b), a === b ? '' : 'mv-up');
                    if (numeric && a !== b) {
                        const diff = b - a;
                        tdB.append(
                            make('span', (diff > 0 ? '+' : '') + diff, 'mv-delta ' + (diff > 0 ? 'pos' : 'neg')),
                        );
                    }
                    tr.append(make('th', k), make('td', String(a)), tdB);
                    table.append(tr);
                }
                row('Type', base.types.join('/'), p.types.join('/'));
                statNames.forEach((key, i) => row(key, base.stats[i], p.stats[i], true));
                row('BST', bst(base), bst(p), true);
                for (const k of ['main', 'hidden', 'growth']) row(fields[k], desc(k, base[k]), desc(k, p[k]));
                row('Passive', '\u2014', label(r) || '\u2014');
                if (r.patch.evo) row('Evolution', desc('evo', base.evo), desc('evo', p.evo));
                box.append(
                    table,
                    note('USUM uses a Gen VII snapshot from Pok\u00e9API. Cyan highlights project changes.'),
                );
            } else {
                const card = make('article'),
                    line = make('div', null, 'mv-split');
                line.append(typePills(p.types), make('b', 'BST ' + bst(p)));
                card.append(line, statBars(p.stats));
                for (const [k, name] of [
                    ['main', 'Main'],
                    ['hidden', 'Hidden'],
                    ['growth', 'Growth'],
                ]) {
                    const section = make('div', null, 'mv-pair');
                    section.append(
                        make('small', name),
                        k === 'growth' ? make('span', desc(k, p[k])) : abilityLinks(p[k], returnHere),
                    );
                    card.append(section);
                }
                box.append(card);
                const passive = make('article');
                passive.append(make('small', 'FIXED PASSIVE'));
                if (r.byMain) {
                    const select = make('select');
                    select.setAttribute('aria-label', 'Main ability');
                    const active = make('div');
                    for (const option of [...p.main, p.hidden].filter(Boolean))
                        select.append(make('option', option));
                    select.onchange = () => {
                        active.replaceChildren(abilityLinks(r.byMain[select.value], returnHere));
                    };
                    select.onchange();
                    passive.append(select, active);
                } else {
                    passive.append(
                        r.passives.length
                            ? abilityLinks(r.passives, returnHere)
                            : make('b', 'None assigned'),
                    );
                }
                if (r.effect) passive.append(make('p', r.effect));
                box.append(passive);
                if (r.note) box.append(note(r.note));
            }
            if (r.proposal) box.append(make('p', 'Proposed only \u00b7 ' + r.proposal, 'mv-review'));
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
                    btn.append(make('strong', name + '  \u203a'), make('small', rule));
                    box.append(btn);
                }
            }
            if (
                database()?.special?.some(
                    (x) =>
                        x.origin.split(' / ').includes(r.form) ||
                        (x.origin === 'Wishiwashi' && r.form.startsWith('Wishiwashi')),
                )
            )
                box.append(
                    button(
                        'Browse related forms',
                        () => select('forms', r.form.split('Wishiwashi ')[0] || 'Wishiwashi'),
                        'mv-quiet',
                    ),
                );
            box.append(campaignLearnset(r, returnHere));
            box.append(button('Open Pok\u00e9API learnset', () => select('canon', r.slug), 'mv-quiet'));
            const foot = make('details');
            foot.append(
                make('summary', 'Sources'),
                note('USUM reference \u00b7 Pok\u00e9API \u00b7 ' + r.slug),
                note(
                    'UBS/UFM 2.2 \u00b7 ' +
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

    let access = 'Any',
        category = 'All',
        expanded = false;
    function forms(openExact = false, offset = 0) {
        search.hidden = false;
        let rows;
        try {
            rows = database()?.special;
        } catch (e) {
            return fail(e);
        }
        if (!rows?.length)
            return void start(
                make('h3', 'Special forms'),
                note(
                    'Import the Alola 0.5/0.6 pack to unlock this tab. Your existing profiles are still available.',
                ),
                button('Open storage', () => select('saved'), 'mv-action'),
            );
        const hits = findSpecial(rows, search.value);
        const scoped = expanded ? hits : hits.filter(coreForm);
        const audited = rows.some((r) => r.bucket);
        const mega = audited && category === 'Mega';
        const countMega = (list) => new Set(list.map((r) => r.form.split(' \u00b7')[0])).size;
        const filtered = scoped.filter(
            (r) =>
                (category === 'All' || r.group === category) &&
                (!mega || access === 'Any' || r.bucket === access),
        );
        const exact = findSpecial(filtered, search.value, true);
        if (openExact && exact.length === 1) return formCard(exact[0], offset);
        const modes = make('div', null, 'mv-quick'),
            buttons = make('div', null, 'mv-cats');
        function choice(text, active, fn) {
            const b = button(text, fn);
            b.setAttribute('aria-pressed', String(active));
            return b;
        }
        modes.append(
            choice('Alola \u00b7 ' + rows.filter(coreForm).length, !expanded, () => {
                expanded = false;
                access = 'Any';
                forms();
            }),
            choice('Full index \u00b7 ' + rows.length, expanded, () => {
                expanded = true;
                forms();
            }),
        );
        for (const name of ['All', ...groups]) {
            const count =
                name === 'Mega' && audited
                    ? countMega(scoped.filter((r) => r.group === 'Mega'))
                    : name === 'All'
                      ? scoped.length
                      : scoped.filter((r) => r.group === name).length;
            buttons.append(
                choice(name + ' ' + count, category === name, () => {
                    category = name;
                    access = 'Any';
                    forms();
                }),
            );
        }
        start(modes, buttons);
        const hints = {
            All: expanded
                ? 'Includes inherited and provisional records. Check availability separately.'
                : 'Regional matches and named campaign cases. Includes conditional profiles.',
            Redux: 'Wild replacement needs an eligible slot after the Flying Trial. Dedicated slots use their own rates.',
            Mega: 'Stone listings are conditional. Redux Megas need a separate compatibility ruling.',
            Totem: 'Boss spoilers \u00b7 One Normal Trial boss per version. Resident Totems and size-only gifts are excluded.',
            Partner: 'Animanga uses the bonded Pichu line. Ilima has Partner Eevee.',
            Venerated: 'Each guardian has a separate profile for its Venerated form.',
        };
        if (mega) {
            const choices = make('div', null, 'mv-chips');
            for (const key of ['Any', 'Player', 'NPC', 'Pending', ...(expanded ? ['Archive'] : [])]) {
                const count = countMega(
                    scoped.filter((r) => r.group === 'Mega' && (key === 'Any' || r.bucket === key)),
                );
                choices.append(
                    choice(key + ' ' + count, access === key, () => {
                        access = key;
                        forms();
                    }),
                );
            }
            body.append(
                choices,
                note(
                    countMega(filtered) +
                        ' Mega names \u00b7 ' +
                        filtered.length +
                        ' builds. Player includes version, trade and playtest cases.',
                ),
            );
        } else body.append(note(hints[category]));
        if (!filtered.length) body.append(note('No matches. Try All or a shorter search.'));
        if (!expanded && search.value && hits.length > scoped.length)
            body.append(
                button(
                    'Show ' + (hits.length - scoped.length) + ' more in full index',
                    () => {
                        expanded = true;
                        category = 'All';
                        access = 'Any';
                        forms();
                    },
                    'mv-quiet',
                ),
            );
        const list = make('div', null, 'mv-list');
        for (const r of filtered) {
            const b = button('', () => formCard(r, body.scrollTop), 'mv-special');
            const left = make('span', r.form);
            left.append(make('small', r.status));
            b.append(left, typePills(r.types), make('span', '\u203a', 'mv-go'));
            list.append(b);
        }
        body.append(list);
        body.scrollTop = offset;
    }
    function formCard(r, offset) {
        search.blur();
        search.hidden = true;
        const top = make('div', null, 'mv-split');
        top.append(
            button('\u2039 Forms', () => forms(false, offset), 'mv-quiet'),
            make('small', r.group.toUpperCase() + ' / ' + r.status),
        );
        const card = make('article'),
            line = make('div', null, 'mv-split');
        line.append(typePills(r.types), make('b', r.stats ? 'BST ' + bst(r) : 'Stats pending'));
        card.append(line);
        if (r.stats) card.append(statBars(r.stats));
        const returnHere = () => formCard(r, offset);
        for (const [lbl, value] of [
            ['Origin', r.origin],
            ['Main', r.main],
            ['Passive', r.passive],
            ['Method', r.stone],
        ]) {
            if (!value) continue;
            const pair = make('div', null, 'mv-pair');
            pair.append(
                make('small', lbl),
                lbl === 'Main' || lbl === 'Passive'
                    ? abilityLinks(value, returnHere)
                    : make('span', value),
            );
            card.append(pair);
        }
        start(top, make('h2', r.form), card);
        if (r.group === 'Redux' || r.form.startsWith('Redux ')) body.append(reduxLearnset(r, returnHere));
        else body.append(note('Form-specific learnset permissions not yet audited; no automatic inheritance.'));
        if (r.mechanic) body.append(note(r.mechanic));
        if (r.note) body.append(note(r.note));
        if (r.proposal) body.append(make('p', 'Proposed only \u00b7 ' + r.proposal, 'mv-review'));
        const guide = {
            Mega: r.stone
                ? 'Requires campaign eligibility and the Mega Ring after Guzma. Disabled in Totem battles.'
                : 'Conditional Redux Mega. Do not assign an ordinary stone automatically.',
            Totem: 'Trial battle only. No Mega Evolution on either side. Owned Totem-sized Pok\u00e9mon use ordinary abilities.',
            Venerated: 'Use the attuned idol to switch forms. Keep Deity abilities separate.',
            Redux: r.regional
                ? 'Check the exact habitat and the Flying Trial gate before a wild replacement.'
                : 'Shared reference outside the regional Dex. No encounter implied.',
            Partner:
                r.status === 'Animanga'
                    ? 'Bonded line. Partner Mega drafts are excluded.'
                    : r.local
                      ? 'Trainer-specific record. No gift implied.'
                      : 'Shared Partner reference. No Alola gift implied.',
        };
        if (r.bucket === 'Player')
            body.append(
                note(
                    'Requires the Ring after Guzma. No Megas during Totem trials. Check access and the exact holder.',
                ),
            );
        else if (!r.bucket)
            body.append(
                note(
                    r.group === 'Redux' && r.focus
                        ? 'Follow UID 319 and the exact local habitat. Wild replacement requires Flying Trial clearance.'
                        : guide[r.group],
                ),
            );
        const ordinary = project().find(
            (a) =>
                r.origin.split(' / ').includes(a.form) ||
                (r.origin === 'Wishiwashi' && a.form === 'Wishiwashi Solo'),
        );
        if (ordinary)
            body.append(
                button(
                    'Open ' + ordinary.form + ' in UBS/UFM',
                    () => select('alola', ordinary.form),
                    'mv-quiet',
                ),
            );
        body.append(
            make(
                'small',
                'Base 2.2 \u00b7 UID ' +
                    r.source +
                    (r.local ? ' \u00b7 Local ' + r.local : '') +
                    (r.group === 'Mega' ? ' \u00b7 Rule 471' : r.group === 'Redux' ? ' \u00b7 Rule 319' : ''),
            ),
        );
    }

    function contextPanel() {
        const c = ctx(),
            key = scope(c);
        let data;
        try {
            data = database();
        } catch (e) {
            return fail(e);
        }
        const idx = registry(data);
        if (!idx)
            return void start(
                make('h3', 'Context injection'),
                note('Import the Alola 0.5/0.6 database first. Earlier packs still work for browsing.'),
                button('Open storage', () => select('saved'), 'mv-action'),
            );
        const prefs = settings(c, data);
        const cap = maxTokens(c.maxContext);
        const abReg = abilities();
        const mvReg = moveRegistry();
        const cachedMv = getCachedMoves();
        function save(changes) {
            if (!key || key !== scope(ctx())) return contextPanel();
            clear(ctx());
            ctx().accountStorage.setItem(key, JSON.stringify({ ...prefs, ...changes }));
            contextPanel();
        }
        const bar = make('div', null, 'mv-split');
        bar.append(make('h3', 'Context injection'));
        if (key) {
            const toggle = button(
                prefs.enabled ? 'On \u00b7 Disable' : 'Enable here',
                () => save({ enabled: !prefs.enabled }),
                prefs.enabled ? 'mv-quiet' : 'mv-action',
            );
            toggle.setAttribute('aria-pressed', String(prefs.enabled));
            bar.append(toggle);
        }
        start(
            bar,
            note(
                key
                    ? 'This chat only. Matching Dex facts' +
                          (abReg ? ' + abilities' : '') +
                          (mvReg || cachedMv.length ? ' + moves' : '') +
                          ' go to your model with each reply.'
                    : 'Open a character or group chat to enable injection. You can still test names below.',
            ),
        );
        const trial = make('input');
        trial.type = 'text';
        trial.placeholder = 'Try a line or find a pin';
        trial.setAttribute('aria-label', trial.placeholder);
        const found = make('div', null, 'mv-quick'),
            result = make('article', null, 'mv-context');
        const display = () => {
            const query = trial.value.trim();
            const list = query ? [{ mes: query }] : c.chat;
            const plan = build(data, list, prefs, c.maxContext, abReg, mvReg, cachedMv);
            result.replaceChildren(
                make(
                    'small',
                    (query ? 'Sample' : 'Chat preview') +
                        ' \u00b7 ~' +
                        plan.size.toLocaleString() +
                        ' / ' +
                        plan.budget.toLocaleString() +
                        ' tokens' +
                        (plan.abilities.length ? ' \u00b7 +' + plan.abilities.length + ' ab' : '') +
                        (plan.moves.length ? ' \u00b7 +' + plan.moves.length + ' mv' : '') +
                        (plan.synergies ? ' \u00b7 +' + plan.synergies + ' syn' : ''),
                ),
                make(
                    'p',
                    plan.text ||
                        (prefs.depth ? 'No exact matches. Try \u201cDecidueye used Spirit Shackle\u201d.' : 'Only pins are included.'),
                ),
            );
            if (plan.skipped.length) result.append(note('Outside the limit \u00b7 ' + plan.skipped.join(', ')));
            found.replaceChildren();
            if (key && query && prefs.pins.length < 3) {
                const q = clean(query);
                const options = [...idx.names.keys()].filter(
                    (n) => !prefs.pins.includes(n) && clean(n).includes(q),
                );
                options.sort((a, b) => a.length - b.length);
                for (const n of options.slice(0, 4))
                    found.append(button('+ ' + n, () => save({ pins: [...prefs.pins, n] }), 'mv-quiet'));
            }
        };
        trial.oninput = display;
        trial.onkeydown = (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                e.preventDefault();
                trial.blur();
            }
        };
        body.append(trial, found);
        if (prefs.pins.length) {
            const pins = make('div', null, 'mv-quick');
            for (const n of prefs.pins)
                pins.append(
                    button('\u00d7 ' + n, () => save({ pins: prefs.pins.filter((x) => x !== n) }), 'mv-quiet'),
                );
            body.append(pins);
        }
        body.append(result);
        function choices(label, key, options) {
            const buttons = make('div', null, 'mv-chips');
            for (const [value, text] of options) {
                const el = button(text, () => save({ [key]: value }));
                el.setAttribute('aria-pressed', String(prefs[key] === value));
                buttons.append(el);
            }
            body.append(make('small', label), buttons);
        }
        if (key) {
            choices('Recent messages', 'depth', [
                [0, 'Pins only'],
                [1, '1'],
                [2, '2'],
                [4, '4'],
            ]);
            const tokenLabel =
                'Maximum tokens' + (cap > 0 ? ' (cap ' + cap.toLocaleString() + ' for this context)' : '');
            const presets = [200, 300, 600, 1000].map((v) => {
                const clamped = cap > 0 ? Math.min(v, cap) : v;
                return [clamped, clamped.toLocaleString()];
            });
            const uniquePresets = [...new Map(presets).entries()];
            choices(tokenLabel, 'limit', uniquePresets);
            const limitInput = make('input');
            limitInput.type = 'number';
            limitInput.min = '1';
            if (cap > 0) limitInput.max = String(cap);
            limitInput.step = '50';
            limitInput.value = String(prefs.limit);
            limitInput.placeholder = 'Custom token limit';
            limitInput.setAttribute('aria-label', 'Custom token limit');
            const applyLimit = () => {
                const raw = Math.floor(Number(limitInput.value));
                if (!Number.isFinite(raw) || raw < 1) {
                    limitInput.value = String(prefs.limit);
                    return;
                }
                const next = cap > 0 ? Math.min(raw, cap) : raw;
                if (next !== prefs.limit) save({ limit: next });
                else limitInput.value = String(next);
            };
            limitInput.onchange = applyLimit;
            limitInput.onkeydown = (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                    e.preventDefault();
                    limitInput.blur();
                }
            };
            body.append(limitInput);
        }
        body.append(
            note(
                'Pins come first. Up to 3 pins and 4 profiles total. Custom/modified abilities auto-link; baseline abilities still inform move synergy without burning standalone tokens. Moves prioritize campaign overrides and recency (common single-word moves require a battle cue like \u201cused Protect\u201d). Confirmed vs. conditional battle states are kept separate.',
            ),
        );
        display();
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
                if (file.size > 2000000)
                    throw Error('Choose the Alola database pack. Use Check lorebook for World Info.');
                const next = validate(JSON.parse(await file.text()));
                if (next.schema === 2) {
                    const indexed = new Set((await catalog()).map((x) => x.slug));
                    if (next.records.some((x) => !indexed.has(x.slug)))
                        throw Error('Unrecognized Pok\u00e9API form in pack.');
                }
                if (
                    (activeKey() === packKey && !['Alola 0.5', 'Alola 0.6 RC1'].includes(next.edition)) ||
                    (activeKey() === oldKey && !['Alola 0.4.1', 'Alola 0.5', 'Alola 0.6 RC1'].includes(next.edition)) ||
                    (activeKey() === fourKey && !next.special)
                )
                    throw Error('Remove the current pack before switching to a previous pack.');
                if (next.schema === 1 && activeKey() === previousKey)
                    throw Error('The full Dex is active. Remove it before importing a 0.2 pack.');
                if (!current(id)) return;
                const key =
                    next.schema === 1
                        ? legacyKey
                        : ['Alola 0.5', 'Alola 0.6 RC1'].includes(next.edition)
                          ? packKey
                          : next.edition === 'Alola 0.4.1'
                            ? oldKey
                            : next.special
                              ? fourKey
                              : previousKey;
                if (
                    ctx().accountStorage.getItem(key) &&
                    !confirm('Replace the saved pack with ' + next.records.length + ' forms?')
                )
                    return;
                ctx().accountStorage.setItem(key, JSON.stringify(next));
                clear(ctx());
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
                          (count === 220
                              ? 'Passive pack \u00b7 0.2'
                              : [packKey, oldKey, fourKey].includes(activeKey())
                                ? database().special.length + ' special profiles \u00b7 ' + database().edition
                                : 'Alola pack \u00b7 0.3')
                    : 'Select the Alola 0.5/0.6 JSON from Files. It saves to this ST account.',
            ),
            input,
            button(
                count && activeKey() !== packKey
                    ? 'Upgrade to 0.6'
                    : count
                      ? 'Replace pack'
                      : 'Import Alola pack',
                () => input.click(),
                'mv-action',
            ),
            msg,
        );
        if (activeKey())
            body.append(
                button(
                    'Remove pack',
                    () => {
                        if (confirm('Remove the Alola pack from this ST account?')) {
                            ctx().accountStorage.removeItem(activeKey());
                            clear(ctx());
                            local = null;
                            storage();
                        }
                    },
                    'mv-quiet',
                ),
            );

        // Ability Registry Storage
        let abReg = null;
        try {
            abReg = abilities();
        } catch {
            body.append(note('Invalid saved Ability Registry. Import a fresh copy.'));
        }
        const abInput = make('input');
        abInput.type = 'file';
        abInput.accept = '.json,application/json';
        abInput.hidden = true;
        const abMsg = note('');
        abInput.onchange = async () => {
            const file = abInput.files?.[0];
            abInput.value = '';
            if (!file) return;
            try {
                if (file.size > 4000000) throw Error('Ability Registry file is too large.');
                const next = validateAbilities(JSON.parse(await file.text()));
                if (!current(id)) return;
                ctx().accountStorage.setItem(abilityKey, JSON.stringify(next));
                cachedAb = null;
                cachedAbText = null;
                clear(ctx());
                storage();
            } catch (e) {
                abMsg.textContent = e.message;
            }
        };
        body.append(
            make('h3', 'Ability Registry (0.6)'),
            note(
                abReg
                    ? abReg.abilities.length + ' abilities loaded \u00b7 ' + abReg.version
                    : 'Import MVE_0_6_1_Ability_Registry.json to unlock the Ability Dex and auto-linked ability context.',
            ),
            abInput,
            button(
                abReg ? 'Replace Ability Registry' : 'Import Ability Registry',
                () => abInput.click(),
                abReg ? 'mv-quiet' : 'mv-action',
            ),
            abMsg,
        );
        if (abReg)
            body.append(
                button(
                    'Remove Ability Registry',
                    () => {
                        if (confirm('Remove the Ability Registry from this ST account?')) {
                            ctx().accountStorage.removeItem(abilityKey);
                            cachedAb = null;
                            cachedAbText = null;
                            clear(ctx());
                            storage();
                        }
                    },
                    'mv-quiet',
                ),
            );

        // Move Registry Storage
        let mvReg = null;
        try {
            mvReg = moveRegistry();
        } catch {
            body.append(note('Invalid saved Move Registry. Import a fresh copy.'));
        }
        const mvInput = make('input');
        mvInput.type = 'file';
        mvInput.accept = '.json,application/json';
        mvInput.hidden = true;
        const mvMsg = note('');
        mvInput.onchange = async () => {
            const file = mvInput.files?.[0];
            mvInput.value = '';
            if (!file) return;
            try {
                if (file.size > 4000000) throw Error('Move Registry file is too large.');
                const next = validateMoves(JSON.parse(await file.text()));
                if (!current(id)) return;
                ctx().accountStorage.setItem(moveKey, JSON.stringify(next));
                cachedMv = null;
                cachedMvText = null;
                clear(ctx());
                storage();
            } catch (e) {
                mvMsg.textContent = e.message;
            }
        };
        body.append(
            make('h3', 'Move Registry (0.7.6)'),
            note(
                mvReg
                    ? mvReg.moves.length + ' moves loaded \u00b7 ' + mvReg.version + ' (USUM 1\u2013' + mvReg.max_canonical_move_id + ')'
                    : 'Import MVE_0_7_6_Move_Registry.json for UBS/UFM move overrides and Horn/Piercing/Drilling tags.',
            ),
            mvInput,
            button(
                mvReg ? 'Replace Move Registry' : 'Import Move Registry',
                () => mvInput.click(),
                mvReg ? 'mv-quiet' : 'mv-action',
            ),
            mvMsg,
        );
        if (mvReg)
            body.append(
                button(
                    'Remove Move Registry',
                    () => {
                        if (confirm('Remove the Move Registry from this ST account?')) {
                            ctx().accountStorage.removeItem(moveKey);
                            cachedMv = null;
                            cachedMvText = null;
                            clear(ctx());
                            storage();
                        }
                    },
                    'mv-quiet',
                ),
            );

        if (count > 220) {
            if (
                ctx().accountStorage.getItem(legacyKey) ||
                ([packKey, oldKey, fourKey].includes(activeKey()) &&
                    ctx().accountStorage.getItem(previousKey)) ||
                ([packKey, oldKey].includes(activeKey()) && ctx().accountStorage.getItem(fourKey)) ||
                (activeKey() === packKey && ctx().accountStorage.getItem(oldKey))
            )
                body.append(note('Your previous pack is preserved. Removing this version restores it.'));
            const fileInput = make('input');
            fileInput.type = 'file';
            fileInput.accept = '.json,application/json';
            fileInput.hidden = true;
            const info = note(
                'Check 218 passive headers and any packed habitat references against the matching Base 2.2 book. The book stays on your device.',
            );
            fileInput.onchange = async () => {
                const f = fileInput.files?.[0];
                fileInput.value = '';
                if (!f) return;
                try {
                    if (f.size > 12000000) throw Error('File too large for this check.');
                    const issues = auditBook(JSON.parse(await f.text()), project());
                    info.textContent = issues.length
                        ? issues.length + ' issues \u00b7 ' + issues.slice(0, 5).join(' / ')
                        : 'All 218 passive headers match.' +
                          (project().some((r) => r.habitat) ? ' All 28 habitat references match.' : '') +
                          ' Rates, stats and effects were not checked.';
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
        const cachedMvCount = getCachedMoves().length;
        body.append(
            make('h3', 'Pok\u00e9API cache'),
            note(
                ids.size +
                    ' Pok\u00e9mon and ' +
                    cachedMvCount +
                    ' USUM moves cached in this browser. Saved lookups work offline while ST is available.',
            ),
        );
        if (ids.size || cachedMvCount)
            body.append(
                button(
                    'Clear Pok\u00e9API cache',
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
                'Search runs locally. Opening a live canon record sends its name to pokeapi.co. Context injection reads the selected message window locally when enabled.',
            ),
        );
    }
    async function browse(openExact = false) {
        const q = search.value.trim(),
            id = start(note('Opening index\u2026'));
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
                    if (!activeKey()) body.append(card);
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
                        make('small', (ids.has(row.id) ? 'Saved   \u00b7   ' : '') + 'ID ' + row.id),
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
            button('\u2039 Results', () => browse(), 'mv-quiet'),
            note('Looking up ' + form.name + '\u2026'),
        );
        let hit;
        try {
            hit = await loadForm(form, refresh);
        } catch (e) {
            if (current(id))
                body.replaceChildren(
                    button('\u2039 Results', () => browse(), 'mv-quiet'),
                    note(e.message),
                    button('Try again', () => detail(form), 'mv-action'),
                );
            return;
        }
        if (!current(id)) return;
        const { data, source } = hit;
        const controls = make('div', null, 'mv-split');
        controls.append(
            button('\u2039 Results', () => browse(), 'mv-quiet'),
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
            const topRow = make('div', null, 'mv-split');
            topRow.append(typePills(p.types), make('b', 'BST ' + p.total));
            card.replaceChildren(
                make('small', old ? 'GEN VII ESTIMATE' : 'CURRENT CANON'),
                topRow,
                make('p', p.abilities.join(' \u00b7 ')),
                statBars(p.values),
                note(
                    old
                        ? 'Reconstructed from Pok\u00e9API history. No UBS/UFM edits.'
                        : 'Pok\u00e9API default data. No UBS/UFM edits.',
                ),
            );
        }
        body.append(sw, card);
        draw(Boolean(data.gen7));
        const campaign = project().find((x) => x.slug === data.slug);
        if (campaign) body.append(button('View UBS/UFM', () => select('alola', campaign.form), 'mv-action'));
        body.append(
            make('h3', 'Ultra Sun / Ultra Moon'),
            note('Tap any move to inspect its stats and cache it for Context injection.'),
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
            wrap.append(make('summary', title(key) + ' \u00b7 ' + group.length));
            for (const m of group) {
                const row = button(
                    '',
                    () => openMoveByName(m.name, () => detail(form)),
                    'mv-row mv-move',
                );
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
        if (tab === 'forms') forms();
        else if (tab === 'canon') browse();
        else if (mode === 'Abilities') abilityList();
        else if (mode === 'Moves') moveList();
        else alola();
    };
    search.onkeydown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (tab === 'forms') forms(true);
            else if (tab === 'canon') browse(true);
            else if (mode === 'Abilities') abilityList(true);
            else if (mode === 'Moves') moveList(true);
            else alola(true);
        }
        e.stopPropagation();
    };
    return select(tab, term, filter);
}

const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = ctx();
for (const [name, help] of Object.entries({
    mvmove: 'Browse the Move Dex or look up a specific move.',
    mvability: 'Browse the Ability Registry or look up a specific ability.',
    mvcontext: 'Preview or enable mechanical context in this chat.',
    mvhabitat: 'Find ordinary Alola locations by area, Pok\u00e9mon or former scan target.',
    mvforms: 'Browse special form profiles.',
    mvform: 'Return one exact special profile to STscript.',
    mve: 'Open the Alola Dex or look up an Alola form.',
    mvalola: 'Return a compact UBS/UFM profile without opening a panel.',
    mvcanon: 'Pok\u00e9API stats and USUM moves for a form or ID.',
    mvdata: 'Return a compact Pok\u00e9API line to STscript without opening a panel.',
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
                    isRequired: !['mve', 'mvforms', 'mvdex', 'mvcontext', 'mvability', 'mvmove'].includes(name),
                }),
            ],
            callback: async (_, value) => {
                const q = String(value ?? '').trim();
                try {
                    if (name === 'mvmove') {
                        return (await show('alola', q, 'moves')) ?? '';
                    }
                    if (name === 'mvability') {
                        return (await show('alola', q, 'abilities')) ?? '';
                    }
                    if (name === 'mvcontext') {
                        show('context');
                        return '';
                    }
                    if (name === 'mvhabitat') return q ? habitats(pack(), q).map(habitatLine).join('\n') : '';
                    if (name === 'mvforms') {
                        show('forms', q);
                        return '';
                    }
                    if (name === 'mvform') {
                        const hits = findSpecial(database()?.special ?? [], q, true);
                        return hits.length === 1 ? specialLine(hits[0]) : '';
                    }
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
                    if (name === 'mve' && !activeKey()) return (await show('canon', q)) ?? '';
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
    btn.onclick = () => show(activeKey() ? 'alola' : 'canon');
    btn.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') btn.click();
    };
    menu.append(btn);
}
mount();
warmMoveCache();
install(ctx, database, abilities, moveRegistry, getCachedMoves);
ctx().eventSource.on(ctx().event_types.APP_READY, mount);

// MVC read-only integration contract (development preview).
import {createProvider} from './provider.js';
globalThis.MVEDataProvider = createProvider({database, abilities, moves:moveRegistry, rawMoves:()=>{const raw=ctx().accountStorage.getItem(moveKey);return raw?JSON.parse(raw):null;}});
