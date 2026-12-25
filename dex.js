import { conditionalInfo } from './conditional.js';
import { classificationRows } from './classification.js';
// Files contain data only. No user query or imported text is ever interpolated into a URL.
export const clean = (s) =>
    String(s ?? '')
        .replaceAll('\u2640', ' f')
        .replaceAll('\u2642', ' m')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f\u2019.']/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
export const title = (s) =>
    s
        .replace(/--(physical|special)$/, ' ($1)')
        .split('-')
        .map((w) => w ? w[0].toUpperCase() + w.slice(1) : '')
        .join(' ').replace(/\((physical|special)\)/g, (_, c) => '(' + c[0].toUpperCase() + c.slice(1) + ')');
export const stats = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
export const statNames = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
const regional = { alola: 'alolan', galar: 'galarian', hisui: 'hisuian', paldea: 'paldean' };
const lycan = /^lycanroc (midday|midnight|dusk)$/;
const shift = (s) => s.replace(lycan, '$1 lycanroc');
export function makeCatalog(rows) {
    return rows.map(([id, slug]) => {
        if (!Number.isInteger(id) || !/^[a-z0-9-]+$/.test(slug)) throw Error('Invalid name index');
        const q = clean(slug),
            aliases = new Set([q, shift(q)]);
        const parts = q.split(' ');
        for (const [key, adjective] of Object.entries(regional)) {
            if (parts.includes(key)) aliases.add(adjective + ' ' + parts.filter((w) => w !== key).join(' '));
        }
        if (parts.includes('mega')) aliases.add('mega ' + parts.filter((w) => w !== 'mega').join(' '));
        if (q === 'type null') aliases.add('typenull');
        if (q === 'mr mime') aliases.add('mrmime');
        if (q === 'farfetchd') aliases.add('farfetch d');
        return { id, slug, name: title(slug), aliases: [...aliases] };
    });
}
export function findForms(catalog, input, partial = false) {
    const q = clean(input);
    if (!q) return [];
    if (/^\d+$/.test(q)) return catalog.filter((c) => c.id === Number(q));
    const exact = catalog.filter((c) => c.aliases.includes(q));
    if (!partial && exact.length) return exact;
    const matches = catalog.filter((c) =>
        c.aliases.some((a) => (partial ? a.includes(q) : a.startsWith(q + ' '))),
    );
    return [...exact, ...matches.filter((c) => !exact.includes(c))];
}
export function exact(catalog, input) {
    const q = clean(input),
        matches = findForms(catalog, input);
    return matches.length === 1 && (matches[0].aliases.includes(q) || matches[0].id === Number(q))
        ? matches[0]
        : null;
}
const safe = (s) => typeof s === 'string' && s.length > 0 && s.length < 2400 && !/[<>{}|\x00-\x1f]/.test(s);
export function readPack(data) {
    if (
        data?.project !== 'UBS/UFM' ||
        data.schema !== 1 ||
        !Array.isArray(data.records) ||
        data.records.length !== 220
    )
        throw Error('Choose the 220-form UBS/UFM passive pack. Full lorebooks use another format.');
    const records = data.records.map(({ form, effect, uid, passives, byMain, condition }) => {
        if (
            !safe(form) ||
            !safe(effect) ||
            !Number.isInteger(uid) ||
            !Array.isArray(passives) ||
            !passives.length ||
            !passives.every(safe) ||
            (condition !== undefined && !safe(condition)) ||
            (byMain !== undefined &&
                (!byMain ||
                    typeof byMain !== 'object' ||
                    Array.isArray(byMain) ||
                    !Object.entries(byMain).every(([k, v]) => safe(k) && passives.includes(v))))
        )
            throw Error('Malformed passive data. The current pack was left alone.');
        return { form, effect, uid, passives, byMain, condition };
    });
    if (new Set(records.map((r) => clean(r.form))).size !== 220) throw Error('Duplicate form in pack');
    return { schema: 1, project: data.project, records };
}
export function passives(records, input, mode = 'form') {
    const q = clean(input);
    if (!q) return [];
    return records.filter((r) => {
        const n = clean(r.form),
            a = [n, shift(n)],
            p = r.passives.map(clean);
        if (mode === 'holders') return p.includes(q);
        if (mode === 'search') return [...a, ...p].some((v) => v.includes(q));
        return a.includes(q) || (q === 'lycanroc' && lycan.test(n));
    });
}
export const label = (r) =>
    r.byMain
        ? Object.entries(r.byMain)
              .map(([a, p]) => a + ' \u2192 ' + p)
              .join(' \u00b7 ')
        : r.passives.join(' or ') + (r.condition ? ' (' + r.condition + ')' : '');
export const summary = (rows) => rows.map((r) => r.form + ' \u2014 ' + label(r)).join('\n');
const gen = (row) => Number(row.generation?.url?.match(/generation\/(\d+)\/?$/)?.[1]);
function historical(base, past, key, field) {
    const slots = new Map(base.map((row) => [key(row), row]));
    for (const row of [...past].filter((p) => gen(p) >= 7).sort((a, b) => gen(b) - gen(a)))
        for (const v of row[field]) slots.set(key(v), v);
    return [...slots.values()];
}
function profile(data, old) {
    const field = (name, key) =>
        old ? historical(data[name], data['past_' + name] ?? [], key, name) : data[name];
    const order = (a, b) => a.slot - b.slot;
    const block = field('stats', (s) => s.stat.name);
    const values = stats.map((s) => block.find((v) => v.stat.name === s)?.base_stat);
    const types = field('types', (r) => r.slot)
        .filter((r) => r.type)
        .sort(order)
        .map((r) => title(r.type.name));
    const abilities = field('abilities', (r) => r.slot)
        .filter((r) => r.ability)
        .sort(order)
        .map((r) => title(r.ability.name) + (r.is_hidden ? ' (HA)' : ''));
    if (values.some((v) => !Number.isInteger(v) || v <= 0 || v > 255) || !types.length || !abilities.length)
        throw Error('Incomplete base data');
    return { values, total: values.reduce((a, b) => a + b, 0), types, abilities };
}
export function compact(raw, form) {
    if (raw.id !== form.id || raw.name !== form.slug || !Array.isArray(raw.moves))
        throw Error('Pok\u00e9API record mismatch');
    const moves = [];
    for (const m of raw.moves)
        for (const v of m.version_group_details) {
            if (v.version_group.name !== 'ultra-sun-ultra-moon') continue;
            moves.push({
                name: title(m.move.name),
                method: v.move_learn_method.name,
                level: v.level_learned_at,
            });
        }
    moves.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
    return {
        id: form.id,
        slug: form.slug,
        name: form.name,
        when: Date.now(),
        current: profile(raw, false),
        gen7:
            moves.length && ['past_stats', 'past_types', 'past_abilities'].every((k) => Array.isArray(raw[k]))
                ? profile(raw, true)
                : null,
        moves,
    };
}
export function compactMove(raw) {
    if (!Number.isInteger(raw?.id) || typeof raw.name !== 'string')
        throw Error('Invalid Pok\u00e9API move data');
    const en =
        (raw.effect_entries || []).find((e) => e.language?.name === 'en') ||
        (raw.flavor_text_entries || []).find((e) => e.language?.name === 'en');
    const rawText = (en?.short_effect || en?.effect || en?.flavor_text || '')
        .replace(/\$effect_chance/g, String(raw.effect_chance ?? ''))
        .replace(/\s+/g, ' ')
        .trim();
    return {
        id: raw.id,
        slug: raw.name,
        name: title(raw.name),
        type: title(raw.type?.name || 'normal'),
        category: title(raw.damage_class?.name || 'status'),
        power: raw.power ?? null,
        accuracy: raw.accuracy ?? null,
        pp: raw.pp ?? null,
        priority: raw.priority ?? 0,
        classification: 'official-baseline',
        tags: [],
        effect: rawText || 'Standard Generation VII move effect.',
        when: Date.now(),
    };
}
export function reference(data, old = true) {
    const p = old && data.gen7 ? data.gen7 : data.current;
    return (
        'Pok\u00e9API \u00b7 ' +
        (p === data.gen7 ? 'Gen VII estimate' : 'current') +
        ' \u00b7 ' +
        data.name +
        ' \u00b7 ' +
        p.types.join('/') +
        ' \u00b7 ' +
        p.values.join('/') +
        ' (BST ' +
        p.total +
        ') \u00b7 ' +
        p.abilities.join(', ')
    );
}

// Schema 2 holds a Gen VII snapshot plus a sparse override for each Alola form.
const allTypes = new Set(
    'Normal Fire Water Grass Electric Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy'.split(
        ' ',
    ),
);
const currentEditions = ['Alola 0.5', 'Alola 0.6 RC1'];
function requirePack(test, field) {
    if (!test) throw Error('Check the Alola pack. Invalid or conflicting ' + field + '.');
}
const listOfText = (list, max) =>
    Array.isArray(list) && list.length <= max && list.every(safe) && new Set(list).size === list.length;
export const resolved = (r) => ({ ...r.base, ...r.patch });
export function validate(data) {
    if (data?.schema === 1) return readPack(data);
    requirePack(
        data?.project === 'UBS/UFM' &&
            data.schema === 2 &&
            safe(data.edition) &&
            Array.isArray(data.records) &&
            data.records.length >= 403 &&
            data.records.length < 600,
        'file format',
    );
    const forms = new Set(),
        slugs = new Set(),
        numbers = new Set(),
        names = new Set();
    for (const r of data.records) {
        requirePack(safe(r?.form) && clean(r.form) && !forms.has(clean(r.form)), 'form name');
        forms.add(clean(r.form));
        names.add(r.form);
        requirePack(
            safe(r.slug) && /^[a-z0-9-]+$/.test(r.slug) && !slugs.has(r.slug),
            r.form + ' identifier',
        );
        slugs.add(r.slug);
        requirePack(Number.isInteger(r.number) && r.number >= 0 && r.number <= 403, 'regional number');
        if (r.number) numbers.add(r.number);
        requirePack(
            Array.isArray(r.sources) && r.sources.every((i) => Number.isSafeInteger(i) && i > 0),
            'source references',
        );
        requirePack(
            listOfText(r.passives, 2) &&
                (!r.passives.length || safe(r.effect)) &&
                ['condition', 'note', 'review', 'effect'].every((k) => r[k] === undefined || safe(r[k])),
            r.form + ' details',
        );
        requirePack(
            r.patch &&
                typeof r.patch === 'object' &&
                !Array.isArray(r.patch) &&
                Object.keys(r.patch).every((k) =>
                    ['main', 'hidden', 'stats', 'growth', 'evo', 'types'].includes(k),
                ),
            r.form + ' patch',
        );
        for (const p of [r.base, resolved(r)]) {
            requirePack(
                listOfText(p?.types, 2) && p.types.length && p.types.every((t) => allTypes.has(t)),
                r.form + ' types',
            );
            requirePack(
                Array.isArray(p.stats) &&
                    p.stats.length === 6 &&
                    p.stats.every((v) => Number.isInteger(v) && v >= 1 && v <= 255),
                r.form + ' stats',
            );
            requirePack(
                listOfText(p.main, 3) &&
                    p.main.length &&
                    (p.hidden === '' || safe(p.hidden)) &&
                    !p.main.includes(p.hidden) &&
                    safe(p.growth),
                r.form + ' abilities or growth',
            );
            requirePack(
                Array.isArray(p.evo) &&
                    p.evo.every((e) => Array.isArray(e) && e.length === 2 && e.every(safe)),
                r.form + ' evolution',
            );
        }
        const p = resolved(r),
            choices = [...p.main, p.hidden].filter(Boolean);
        if (r.passives.length > 1 || r.byMain !== undefined) {
            requirePack(
                r.byMain &&
                    typeof r.byMain === 'object' &&
                    Object.keys(r.byMain).length === choices.length &&
                    choices.every((a) => Object.hasOwn(r.byMain, a) && r.passives.includes(r.byMain[a])),
                r.form + ' passive branches',
            );
        }
        if (r.passives.some((a) => choices.includes(a)) && !r.review)
            r.review =
                'One main ability repeats the fixed passive. Check the assignment before combining their effects.';
    }
    if (data.special !== undefined || ['Alola 0.4', 'Alola 0.4.1', ...currentEditions].includes(data.edition))
        validateSpecial(data.special);
    requirePack(numbers.size === 403, 'regional coverage');
    for (const r of data.records)
        for (const p of [r.base, resolved(r)])
            requirePack(
                p.evo.every(([n]) => n !== r.form && names.has(n)),
                r.form + ' evolution target',
            );
    if (['Alola 0.4.1', ...currentEditions].includes(data.edition)) {
        const sites = data.records.filter((r) => r.habitat);
        requirePack(
            sites.length === 28 && new Set(sites.map((r) => r.habitat.uid)).size === 28,
            '28 distinct habitats',
        );
        for (const r of sites) {
            const h = r.habitat;
            requirePack(
                h.mon === r.form &&
                    h.rate === 5 &&
                    Number.isSafeInteger(h.uid) &&
                    r.sources.includes(h.uid) &&
                    [h.place, h.method, h.level, h.target, h.island].every(safe) &&
                    (h.redux === undefined || typeof h.redux === 'boolean'),
                'habitat for ' + r.form,
            );
        }
        for (const r of data.special.filter((r) => r.group === 'Mega')) {
            requirePack(
                ['NPC', 'Player', 'Pending', 'Archive'].includes(r.bucket) &&
                    r.focus === (r.bucket !== 'Archive') &&
                    (r.bucket !== 'Player' || (safe(r.stone) && r.passive !== 'Pending')),
                'Mega access for ' + r.form,
            );
        }
    }
    for (const r of [...data.records, ...(data.special ?? [])])
        requirePack(r.proposal === undefined || safe(r.proposal), 'review note');
    if (currentEditions.includes(data.edition)) {
        requirePack(Array.isArray(data.localForms) && data.localForms.length === 2, 'local forms');
        for (const r of data.localForms) {
            requirePack(
                ['Alolan Elgyem', 'Alolan Beheeyem'].includes(r.form) &&
                    !names.has(r.form) &&
                    [r.main, r.types, r.passive].every(safe) &&
                    (r.stats === null ||
                        (Array.isArray(r.stats) &&
                            r.stats.length === 6 &&
                            r.stats.every(Number.isSafeInteger))),
                'Alolan profile',
            );
            names.add(r.form);
        }
        for (const r of [...data.localForms, ...data.special, ...data.records])
            requirePack(r.mechanic === undefined || safe(r.mechanic), 'mechanic');
    }
    return data;
}
export function habitats(rows, query) {
    const q = clean(query);
    const sites = rows.map((r) => r.habitat).filter(Boolean);
    const exact = sites.filter((h) => [h.place, h.target, h.mon, h.island].some((x) => clean(x) === q));
    return (
        exact.length
            ? exact
            : sites.filter((h) =>
                  [h.place, h.target, h.mon, h.island, h.method].some((x) => clean(x).includes(q)),
              )
    ).sort((a, b) => a.uid - b.uid);
}
export const habitatLine = (h) =>
    h.island +
    ' \u00b7 ' +
    h.place +
    ' \u00b7 ' +
    h.method +
    ' \u00b7 ' +
    h.mon +
    ' ' +
    h.rate +
    '% \u00b7 Lv' +
    h.level +
    ' \u00b7 Both versions, day/night' +
    (h.redux ? ' \u00b7 After Flying Trial 4% ordinary + 1% Redux' : '') +
    ' \u00b7 UID ' +
    h.uid;
export const bst = (p) => p.stats.reduce((a, b) => a + b, 0);
export function matchAlola(rows, input, options = 'search') {
    const q = clean(input);
    if (!q) return rows;
    if (options === 'holders') return passives(rows, q, 'holders');
    if (/^\d+$/.test(q)) return rows.filter((r) => r.number && Number(q) === Number(r.number));
    const names = (r) =>
        [
            clean(r.form),
            shift(clean(r.form)),
            clean(r.slug),
            ...(r.form.startsWith('Kantonian ') ? [clean(r.form.slice(10))] : []),
            ...(r.form === 'Decidueye' ? ['alolan decidueye'] : []),
        ].filter(Boolean);
    const exactRows = rows.filter((r) => names(r).includes(q));
    if (options === 'form') {
        if (exactRows.length) return exactRows;
        return rows.filter(
            (r) => ['lycanroc', 'wishiwashi', 'oricorio'].includes(q) && clean(r.form).startsWith(q + ' '),
        );
    }
    const other = rows.filter((r) => {
        const p = resolved(r);
        return (
            !exactRows.includes(r) &&
            [...names(r), ...(p.types ?? []), ...(p.main ?? []), p.hidden, ...r.passives].some((v) =>
                clean(v).includes(q),
            )
        );
    });
    return [...exactRows, ...other];
}
export const evoLabel = (pair) => pair[0] + ' \u00b7 ' + pair[1];
export function alolaLine(r) {
    if (!r.base) return summary([r]);
    const p = resolved(r);
    return [
        'UBS/UFM',
        r.form,
        p.types.join('/'),
        p.stats.join('/') + ' (BST ' + bst(p) + ')',
        'Main ' + p.main.join(' or ') + (p.hidden ? ' \u00b7 HA ' + p.hidden : ''),
        'Passive ' + (label(r) || 'none assigned'),
        p.growth + ' growth',
        ...p.evo.map(evoLabel),
        r.review || '',
    ]
        .filter(Boolean)
        .join(' \u00b7 ');
}
export function auditBook(book, rows) {
    if (!book?.entries || !String(book.name).startsWith('UBS_UFM_Base_2_2'))
        throw Error('Select the UBS/UFM 2.2 World Info JSON.');
    const issues = [],
        seen = new Set();
    for (const e of Object.values(book.entries)) {
        if (e.disable || !Number.isInteger(e.uid) || e.uid < 9950001 || e.uid > 9950218) continue;
        if (seen.has(e.uid)) issues.push('Duplicate UID ' + e.uid);
        seen.add(e.uid);
        const candidates = rows.filter((r) => r.sources.includes(e.uid) && r.passives.length);
        if (e.uid === 9950218) {
            if (
                !e.content.includes('Midday alone has Hyper Cutter') ||
                !e.content.includes('Midnight and Dusk retain Inner Focus')
            )
                issues.push('Check Lycanroc\u2019s three forms.');
            continue;
        }
        const m = e.content.match(
            /^\[UBS\/UFM \| ALOLA #(\d+) \| APPROVED\]\r?\nExact form: (.+?)\. (?:Choose one[^\n]*?)?Fixed passive: ([^.]+)\./,
        );
        if (!m) {
            issues.push('Check header for UID ' + e.uid);
            continue;
        }
        const row = candidates.find(
            (r) => r.number === Number(m[1]) && (r.form === m[2] || r.form.startsWith(m[2] + ' ')),
        );
        if (!row) {
            issues.push('Form mismatch for ' + m[2]);
            continue;
        }
        const expected = row.passives.join(' or ') + (row.condition ? ' (' + row.condition + ')' : '');
        if (expected !== m[3]) issues.push(m[2] + ' \u00b7 pack ' + expected + ' / book ' + m[3]);
    }
    for (let i = 9950001; i <= 9950218; i++) if (!seen.has(i)) issues.push('Missing or disabled UID ' + i);
    for (const { habitat: h } of rows.filter((r) => r.habitat)) {
        const entry = book.entries[h.uid];
        if (
            !entry ||
            entry.disable ||
            !entry.content?.includes('0.4.1') ||
            !entry.content?.includes(h.mon + ' ') ||
            !book.entries[9982001]?.content?.includes(
                h.place + ' \u00b7 ' + h.mon + ' \u00b7 ' + h.method + ' \u00b7 Lv' + h.level + ' \u00b7 UID' + h.uid,
            )
        )
            issues.push('Check habitat UID ' + h.uid + ' for ' + h.mon);
    }
    return issues;
}

export const groups = ['Redux', 'Mega', 'Totem', 'Partner', 'Venerated'];
function validateSpecial(special) {
    requirePack(Array.isArray(special) && special.length > 0 && special.length < 1000, 'special profiles');
    const names = new Set();
    for (const r of special) {
        requirePack(
            groups.includes(r?.group) &&
                [r.form, r.origin, r.types, r.main, r.passive, r.status].every(safe) &&
                typeof r.focus === 'boolean' &&
                typeof r.regional === 'boolean' &&
                (r.local === undefined || (Number.isSafeInteger(r.local) && r.local > 0)) &&
                Number.isSafeInteger(r.source) &&
                r.source >= 0 &&
                [r.stone, r.note].every((x) => x === undefined || safe(x)),
            'special profile',
        );
        const key = clean(r.form);
        requirePack(key && !names.has(key), 'special name');
        names.add(key);
        requirePack(
            r.types === 'Unspecified' ||
                (r.types.split('/').length <= 2 && r.types.split('/').every((t) => allTypes.has(t))),
            'special types',
        );
        requirePack(
            r.stats === null ||
                (Array.isArray(r.stats) &&
                    r.stats.length === 6 &&
                    r.stats.every((n) => Number.isInteger(n) && n > 0 && n <= 255)),
            'special stats',
        );
    }
}
export const coreForm = (r) => r.focus;
export function findSpecial(rows, term, exactOnly = false) {
    const q = clean(term);
    if (exactOnly)
        return q
            ? rows.filter((r) =>
                  [clean(r.form), ...(r.group === 'Mega' ? [] : [clean(r.group + ' ' + r.origin)])].includes(
                      q,
                  ),
              )
            : [];
    const words = q.split(' ');
    return rows.filter((r) => {
        const index = clean(
            [
                r.form,
                r.group,
                r.origin,
                r.types,
                r.stone,
                r.main,
                r.passive,
                r.status,
                r.source,
                r.local,
            ].join(' '),
        ).split(' ');
        return words.every((w) => index.some((x) => x.startsWith(w)));
    });
}
export function specialLine(r) {
    return [
        r.form,
        r.types,
        r.stats ? r.stats.join('/') + ' (' + bst(r) + ' BST)' : 'Stats pending',
        'Main ' + r.main,
        'Passive ' + r.passive,
        r.stone,
        r.status,
        r.note,
        'UID ' + r.source,
    ]
        .filter(Boolean)
        .join(' \u00b7 ');
}

// Ability Registry (MVE 0.6+)
export function validateAbilities(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.abilities) || !data.abilities.length)
        throw Error('Choose a valid MVE Ability Registry JSON.');
    const seen = new Set();
    for (const a of data.abilities) {
        if (!a || typeof a.name !== 'string' || !a.name.trim())
            throw Error('Invalid ability entry in registry.');
        const key = clean(a.name);
        if (!key || seen.has(key)) throw Error('Duplicate or invalid ability: ' + a.name);
        seen.add(key);
    }
    return {
        version: typeof data.version === 'string' ? data.version : '0.6',
        status: typeof data.status === 'string' ? data.status : '',
        global_rules: Array.isArray(data.global_rules) ? data.global_rules : [],
        migration_aliases:
            data.migration_aliases && typeof data.migration_aliases === 'object'
                ? data.migration_aliases
                : {},
        retired_without_automatic_replacement: Array.isArray(data.retired_without_automatic_replacement)
            ? data.retired_without_automatic_replacement
            : [],
        abilities: data.abilities,
    };
}

let prevAbReg, prevAbIdx;
export function abilityIndex(reg) {
    if (!reg?.abilities) return null;
    if (reg === prevAbReg) return prevAbIdx;
    const byKey = new Map();
    const aliases = new Map();
    for (const a of reg.abilities) byKey.set(clean(a.name), a);
    for (const [oldName, newName] of Object.entries(reg.migration_aliases || {})) {
        aliases.set(clean(oldName), clean(newName));
    }
    for (const a of reg.abilities) {
        if (a.replacement) aliases.set(clean(a.name), clean(a.replacement));
    }
    prevAbReg = reg;
    return (prevAbIdx = { byKey, aliases });
}

export function resolveAbility(reg, name) {
    const idx = abilityIndex(reg);
    if (!idx) return null;
    const raw = String(name || '')
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/^HA\s+/i, '')
        .trim();
    const key = clean(raw);
    if (!key) return null;
    const target = idx.aliases.get(key);
    if (target && idx.byKey.has(target)) return idx.byKey.get(target);
    return idx.byKey.get(key) ?? null;
}

export function findAbilities(reg, input, filter = 'All') {
    if (!reg?.abilities) return [];
    const q = clean(input);
    const pred = {
        All: (a) => a.classification !== 'retired-migration-only',
        Original: (a) => a.classification === 'mega-verse-original',
        Modified: (a) => a.classification === 'official-modified',
        Official: (a) => a.classification === 'official-baseline',
        Review: (a) =>
            a.implementation_status === 'clarification-required' ||
            String(a.implementation_status || '').includes('deferred'),
    };
    const list = reg.abilities.filter(pred[filter] || pred.All);
    if (!q) return list;
    const exactHit = list.filter((a) => clean(a.name) === q);
    const others = list.filter((a) => {
        if (exactHit.includes(a)) return false;
        const holders = (a.current_distribution || []).map((d) => d.form).join(' ');
        return [a.name, a.definition || '', a.classification || '', holders].some((v) =>
            clean(v).includes(q),
        );
    });
    return [...exactHit, ...others];
}

export function abilityLine(a) {
    const tag =
        a.classification === 'mega-verse-original'
            ? 'Original'
            : a.classification === 'official-modified'
              ? 'Modified'
              : a.classification === 'retired-migration-only'
                ? 'Retired'
                : 'Gen VII Baseline';
    return [
        a.name,
        tag,
        a.replacement ? 'Use ' + a.replacement : a.definition || 'Standard Generation VII effect.',
    ]
        .filter(Boolean)
        .join(' \u00b7 ');
}

// Move Registry (MVE 0.6+)
export function validateMoves(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.moves) || !data.moves.length)
        throw Error('Choose a valid MVE Move Registry JSON.');
    const seen = new Set();
    for (const m of data.moves) {
        if (!m || typeof m.name !== 'string' || !m.name.trim())
            throw Error('Invalid move entry in registry.');
        const key = clean(m.name);
        if (!key || seen.has(key)) throw Error('Duplicate or invalid move: ' + m.name);
        seen.add(key);
    }
    return {
        version: typeof data.version === 'string' ? data.version : '0.6',
        max_canonical_move_id: Number.isInteger(data.max_canonical_move_id) ? data.max_canonical_move_id : 742,
        excluded_moves: Array.isArray(data.excluded_moves) ? data.excluded_moves : [],
        rules: data.rules || {},
        moves: data.moves.filter(m => !m.mechanicsStatus || m.mechanicsStatus === "approved").map(m => {
            if (!m.origin || (m.classification && m.effect)) return m;
            const known = {"Spirit Shackle": {type:"Ghost",category:"Special",power:80,accuracy:100,pp:10,priority:0}, "Multi-Attack": {type:"Normal",category:"Physical",power:95,accuracy:100,pp:10,priority:0}, "Will-O-Wisp": {type:"Ghost",category:"Status",accuracy:85,pp:15,priority:0}, "Defog": {type:"Flying",category:"Status",pp:15,priority:0}, "Guardian of Alola": {type:"Variable",category:"Variable",power:190}, "Sinister Arrow Raid": {type:"Ghost",category:"Special",power:180}, "Let's Snuggle Forever": {type:"Fairy",category:"Special",power:190}};
            const fields = Object.fromEntries(Object.entries(m).filter(([k,v]) => v != null));
            return {...m, ...fields, ...known[m.name], type: known[m.name]?.type || (m.type === "originally" ? "Variable" : m.type ? title(m.type) : "Unresolved"), category: known[m.name]?.category || (m.category ? title(m.category) : "Unresolved"), classification: m.origin.startsWith("original_") ? "mega-verse-original" : "official-modified", effect:m.description, note:[m.distributionStatus,m.distribution].filter(Boolean).join(" · ")};
        }),
    };
}

// Modern source metadata only; never overwrite historical move stats or effects.
const classificationByName = new Map(classificationRows.map(r => [clean(r.name), r]));
const classificationById = new Map();
for (const r of classificationRows) if (Number.isInteger(r.id) && r.id >= 1 && r.id <= 742) {
    if (!classificationById.has(r.id) || /\((Physical|Special)\)$/.test(r.name)) classificationById.set(r.id,r);
}
export const bundledMoveCatalog = [...classificationById.values()].map(r => ({id:r.id, name:r.name, slug:String(r.id), classification:'official-baseline', catalogOnly:true, tags:[]}));
export function isZMove(m) {
    return m?.origin === 'original_z' || (Number(m?.id) >= 622 && Number(m?.id) <= 657) ||
        ['Sinister Arrow Raid', "Let's Snuggle Forever", 'Guardian of Alola'].some(n => clean(n) === clean(m?.name));
}
const signatureZ = new Set('Catastropika|Stoked Sparksurfer|Extreme Evoboost|Pulverizing Pancake|Genesis Supernova|Malicious Moonsault|Oceanic Operetta|Soul-Stealing 7-Star Strike|Clangorous Soulblaze|Splintered Stormshards|Searing Sunraze Smash|Menacing Moonraze Maelstrom|Light That Burns the Sky|Ten Million Volt Thunderbolt|10 000 000 Volt Thunderbolt|Twinkle Tackle|Never-Ending Nightmare'.split('|').map(clean));
export function classifyMove(m) {
    if (isZMove(m) || signatureZ.has(clean(m.name))) return {...m, tags: ['z-move'], classificationSource:'z-move-policy'};
    const meta = classificationByName.get(clean(m.name)) || classificationById.get(Number(m.id));
    const tags = new Set([...(meta?.tags || []), ...(m.tags || [])]);
    const hits = meta?.properties?.multihit;
    if (typeof hits === 'string' && /^\d+$/.test(hits)) tags.add('fixed-multihit');
    if (tags.has('fixed-multihit')) tags.add('multihit');
    return {...m, tags:[...tags], classificationSource:meta?.status || 'unclassified', sourceProperties:meta?.properties || {}};
}
export function moveConditions(m) { return conditionalInfo(m, clean(m.name)); }
export function moveInteractions(m, abilityReg = null) {
    const tags = new Set(m.tags || []), rows = [];
    const cat = clean(m.category), damaging = ['physical','special','adaptive'].includes(cat), status = cat === 'status';
    const name = clean(m.name), type = clean(m.type);
    const seen = new Set();
    const add = (n, role, effect) => {
        const k = n + '|' + role;
        if (seen.has(k)) return;
        seen.add(k);
        rows.push({name: n, role, effect, definition: resolveAbility(abilityReg, n)?.definition || null});
    };
    const available = (n, role, effect) => { if (resolveAbility(abilityReg, n)) add(n, role, effect); };
    if (tags.has('z-move')) return rows;
    if (tags.has('ohko')) { add('No Guard','Either','Normal OHKO accuracy interaction remains legal; custom classification benefits excluded.'); return rows; }

    const info = moveConditions(m);
    const fixedDmg = Boolean(info.fixed) || ['sonic boom','dragon rage','seismic toss','night shade','psywave','super fang','natures madness','endeavor','counter','mirror coat','metal burst','bide','final gambit'].includes(name);

    // Tag-based offensive & defensive interactions
    if (damaging && tags.has('slicing')) {
        add('Sharpness','Attacker','×1.5 damage');
        available('Photo-cleave','Attacker','Splits slicing move into two 50%-BP strikes; Sharpness applies normally.');
        add('Shell Armor','Defender','Critical immunity; halves slicing damage.');
       
    }
    if (damaging && tags.has('horn')) add('Mighty Horn','Attacker','×1.5 damage');
    if (damaging && tags.has('piercing')) add('Impale','Attacker','×1.3 damage');
    if (damaging && (tags.has('horn') || tags.has('piercing') || tags.has('drilling'))) {
        available("Hunter's Horn",'Attacker','Never misses and bypasses defensive boosts and damage-reducing abilities.');
    }
    if (damaging && (tags.has('piercing') || tags.has('drilling'))) add('Piercing Drill','Attacker','Full damage through protection; ignores additional protection effects.');
    else if (damaging && tags.has('contact')) add('Piercing Drill','Attacker','25% damage through protection; additional effects retained.');

    if (tags.has('sound')) {
        if (damaging) {
            add('Punk Rock','Attacker','×1.3 damage');
            available('Amplifier','Attacker','×1.3 damage');
            available('Loud Bang','Attacker','First sound move ×1.5 once per battle.');
            available('Liquid Voice','Attacker','Converts damaging sound move to Water without an extra power boost.');
            add('Punk Rock','Defender','Halves sound damage');
        }
        available('Festivities','Attacker','Sound/dance moves heal self and active allies 1/16 HP once per turn.');
        add('Soundproof','Defender','Blocks sound moves from others');
        add('Noise Cancel','Defender','Blocks sound moves from others');
    }
    if (tags.has('contact')) {
        available('Long Reach','Attacker','Removes contact for the holder’s moves.');
        available('Far from the Tree','Attacker','Removes contact for the holder’s moves.');
        if (damaging) {
            add('Tough Claws','Attacker','×1.3 damage');
            available('Big Pecks','Attacker','×1.3 damage for outgoing contact moves.');
            available('Unseen Fist','Attacker','Contact damage deals 25% through protection.');
            available('Poison Touch','Attacker','30% chance to poison an eligible target on contact.');
            available('Lethal Touch','Attacker','30% chance to badly poison an eligible target on contact.');
            available('Spicy Spray','Attacker','Contact burns the target.');
            available('Poison Quills','Attacker','30% chance to poison on outgoing contact.');
            available('Venoblaze Pincers','Attacker','Outgoing contact: 10% burn, 10% poison, 80% none.');
            available('Abominable Strength','Attacker','Outgoing contact: 15% Hail/Snow, 15% Freeze, 70% none.');
            available('Lockdown','Attacker','Successful contact prevents target from repeating the same move consecutively.');
            available('Voracious','Attacker','Contact heals 1/8 HP (1/4 if consuming target Berry).');
            available('Fists That Defends against Evil','Attacker','After contact, holder takes half damage from opponents.');
            available('Fists That Destroys evil','Attacker','Contact deals ×2 damage if an ally fainted this or previous turn.');
            add('Fluffy','Defender','Halves contact damage; Fire modifier separate');
            available('Aura Guard','Defender','Halves incoming contact damage.');
            available('Inflatable','Defender','Halves incoming contact damage.');
            add('Iron Barbs','Defender','Contact retaliation (1/8 max HP per hit)');
            add('Rough Skin','Defender','Contact retaliation (1/8 max HP per hit)');
            available('Pressure Membrane','Defender','Contact attacker loses 1/16 max HP once per move.');
            available('Crispy Cream','Defender','Incoming contact: 15% burn, 15% Frostbite, 70% none.');
            available('Permafrost','Defender','Incoming contact: 35% Frostbite once per move.');
            available('Drowsing','Defender','Incoming contact: 30% drowsiness (sleep at end of next turn).');
            available('Raw Wood','Defender','Incoming contact: 20% Splinters (1/16 HP for 3 turns).');
            available('Loose Rocks','Defender','Incoming contact sets Stealth Rock once per battle.');
            available('Poison Quills','Defender','Incoming contact retaliation: 1/8 HP per strike.');
            available('Gooey','Defender','Incoming contact lowers attacker Speed one stage.');
            available('Aftermath','Defender','KO by contact deals 1/4 attacker max HP.');
        }
        for (const n of ['Static','Flame Body','Poison Point','Effect Spore','Cute Charm']) available(n,'Defender','May trigger on eligible incoming contact; see ability definition.');
    } else if (damaging) {
        available('Freezing Point','Defender','Incoming non-contact damaging moves have 30% chance to inflict Frostbite.');
        available('Reprisal Barbs','Defender','Incoming non-contact damaging retaliation: 1/8 attacker max HP once per move.');
    }

    if (damaging && tags.has('biting')) add('Strong Jaw','Attacker','×1.5 damage');
    if (damaging && tags.has('punching')) add('Iron Fist','Attacker','×1.2 damage');
    if (tags.has('pulse') && (damaging || name === 'heal pulse')) {
        add('Mega Launcher','Attacker',damaging?'×1.5 damage':'×1.5 recovery');
        if (damaging) {
            available('Power Core','Attacker','×1.3 damage for beam/pulse moves.');
            available('Dead Eye','Attacker','Arrow, Cannon and Pulse moves never miss.');
        }
    }
    const BEAM_MOVES = new Set(['aurora beam','bubble beam','charge beam','hyper beam','ice beam','psybeam','signal beam','solar beam','moongeist beam','prismatic laser','meteor beam']);
    if (damaging && (BEAM_MOVES.has(name) || name.includes('beam'))) {
        available('Power Core','Attacker','×1.3 damage for beam/pulse moves.');
    }
    if (damaging && (name.includes('cannon') || name === 'snipe shot')) {
        available('Dead Eye','Attacker','Arrow, Cannon and Pulse moves never miss.');
    }
    if (tags.has('multihit') && !tags.has('fixed-multihit') && !tags.has('party-dependent-multihit') && name !== 'beat up') add('Skill Link','Attacker','Maximum hits if eligible variable-hit move');
    if (tags.has('ball-bomb')) available('Bulletproof','Defender','Immune to eligible ball and bomb moves.');
    if (tags.has('wind')) {
        available('Wind Rider','Defender','Immune to wind moves; raises Attack one stage.');
        if (name !== 'tailwind') available('Aerodynamics','Defender','Immune to wind moves; +1 Speed.');
    }
    if (tags.has('powder')) available('Overcoat','Defender','Blocks powder moves.');
    if (tags.has('dance')) {
        available('Dancer','Observer','Copies eligible dance moves used by another Pokémon.');
        available('Festivities','Attacker','Sound/dance moves heal self and active allies 1/16 HP once per turn.');
        available('Two Step','Attacker','Manually selected successful dance triggers 50 BP Revelation Dance once per turn.');
    }
    if (damaging && (tags.has('recoil') || tags.has('crash-damage'))) {
        available('Reckless','Attacker','×1.2 damage for eligible recoil or crash moves.');
        available('Cloudburst','Attacker','×1.2 damage for recoil/self-KO moves.');
    }
    if (damaging && tags.has('recoil') && name !== 'struggle') available('Rock Head','Attacker','Prevents ordinary move recoil; not crash damage.');
    if (['explosion','self destruct','mind blown'].includes(name)) {
        available('Damp','Either','Prevents explosive self-KO moves.');
        available('Cloudburst','Attacker','×1.2 damage for recoil/self-KO moves.');
    }
    if (tags.has('healing') || tags.has('draining')) available('Triage','Attacker','+3 priority if eligible healing move.');
    if (tags.has('draining')) available('Liquid Ooze','Defender','Draining moves damage the user instead of healing.');
    if (damaging && typeof m.power === 'number' && m.power > 0 && m.power <= 60 && !fixedDmg) {
        available('Technician','Attacker','×1.5 if actual per-hit base power is 60 or less before ability bonuses; variable power requires evaluation.');
        available('Juggernaut','Defender','Halves incoming direct damage for intrinsic BP ≤60 per strike.');
    }
    if (status) {
        available('Prankster','Attacker','+1 priority; opposing Dark targets are immune to eligible boosted moves.');
        available('Deliberation','Attacker','Status moves cannot be redirected or restricted.');
    }
    if (status && tags.has('reflectable')) available('Magic Bounce','Defender','Reflects eligible status moves.');
    if (['taunt','encore','torment','disable','heal block','attract'].includes(name)) available('Aroma Veil','Defender','Protects holder and allies from move-restricting effects.');
    if (Number(m.priority) > 0) for (const n of ['Dazzling','Queenly Majesty','Pretty Princess']) available(n,'Defender','Blocks opposing increased-priority moves targeting holder or allies.');

    // Type-specific offensive & defensive interactions
    if (damaging) {
        if (['rock','ground','steel'].includes(type)) available('Sand Force','Attacker','×1.3 damage for Rock, Ground and Steel moves in sandstorm.');
        if (type === 'rock') {
            available('Rocky Exterior','Attacker','×1.5 damage for Rock moves.');
            available('Heart in the Stars','Attacker','×1.2 damage for Fairy/Rock moves during Gravity.');
            available('Crust Coat','Defender','Halves incoming Rock damage.');
            available('Mountaineer','Defender','Immune to Rock attacks.');
            available('Furnace','Defender','Surviving opposing Rock hit grants +2 Speed once per switch-in.');
        }
        if (type === 'ground') {
            available('Earthbound','Attacker','×1.2 damage for Ground moves.');
            if (cat === 'physical') available('One for All','Attacker','Physical Ground damaging moves become special.');
            available('Levitate','Defender','Immune to Ground moves while ungrounded (Thousand Arrows/grounding bypass).');
            available('Eelevate','Defender','Immune to Ground moves while ungrounded.');
            available('Earth Eater','Defender','Absorbs Ground moves and heals 1/4 max HP.');
            available('Liquid Armor','Defender','Halves incoming Ground damage.');
            available('Lift-off','Defender','In Electric Terrain, avoids incoming Ground move once per turn.');
        }
        if (type === 'steel') available('Steelworker','Attacker','×1.5 damage for Steel moves.');
        if (type === 'water') {
            available('Water Bubble','Attacker','×2 damage for Water moves.');
            available('Pressurized Bubble','Attacker','×2 damage for Water moves.');
            available('Evaporate','Attacker','Water damaging moves become Fire ×1.2.');
            available('Catastrophe','Attacker','Ignores adverse weather reduction and deals ×1.2 in adverse weather only.');
            available('Water Absorb','Defender','Absorbs Water moves and heals 1/4 max HP.');
            available('Dry Skin','Defender','Absorbs Water moves and heals 1/4 max HP.');
            available('Storm Drain','Defender','Draws in and absorbs Water moves (+1 SpA).');
            available('Water Compaction','Defender','Halves incoming Water damage and raises Defense +2.');
            available('Molten Armor','Defender','Halves incoming Water damage.');
            available('Boiling Temperature','Defender','Raises Speed +6 after a damaging Fire or Water hit.');
        }
        if (type === 'fire') {
            available('Fire Mane','Attacker','×1.5 relevant offensive stat for Fire moves.');
            available('Flaming Sun','Attacker','Grants Fire STAB.');
            available('Molten Down','Attacker','Fire hits Rock super effectively instead of resisted.');
            available('Catastrophe','Attacker','Ignores adverse weather reduction and deals ×1.2 in adverse weather only.');
            available('Flash Fire','Either','Absorbs Fire moves; boosts own Fire damage ×1.5 while active.');
            available('Thick Fat','Defender','Halves incoming Fire and Ice damage.');
            available('Heatproof','Defender','Halves incoming Fire damage.');
            available('Water Bubble','Defender','Halves incoming Fire damage.');
            available('Pressurized Bubble','Defender','Halves incoming Fire damage.');
            available('Dry Skin','Defender','Takes ×1.25 incoming Fire damage.');
            available('Fluffy','Defender','Doubles incoming Fire damage.');
            available('Boiling Temperature','Defender','Raises Speed +6 after a damaging Fire or Water hit.');
        }
        if (type === 'electric') {
            available('Transistor','Attacker','×1.3 damage for Electric moves.');
            available('Amped','Attacker','×1.3 Electric damage below one-third HP.');
            available('Thunderous Bond','Attacker','×1.2 Electric damage during Electric Terrain.');
            available('Overcharge','Attacker','Electric hits Electric super effectively; can paralyze Electric targets.');
            available('Virus','Attacker','Splits paralysis chance with bad poison (or 10% bad poison if none).');
            available('Volt Absorb','Defender','Absorbs Electric moves and heals 1/4 max HP.');
            available('Lightning Rod','Defender','Draws in and absorbs Electric moves (+1 SpA).');
            available('Motor Drive','Defender','Absorbs Electric moves (+1 Speed).');
            available('Limber','Defender','Halves incoming Electric damage.');
        }
        if (type === 'grass') {
            available('Green Thumb','Attacker','Grants Grass STAB ×1.5.');
            available('Venerated Sloth','Attacker','Personal Grassy Terrain: Grass moves ×1.3.');
            available('Sap Sipper','Defender','Absorbs Grass moves (+1 Attack).');
        }
        if (type === 'ice') {
            available('Frozen Soul','Attacker','×1.3 damage for Ice moves.');
            available('Cryomancy','Attacker','×1.3 Ice damage at or below one-third HP.');
            available('Thick Fat','Defender','Halves incoming Fire and Ice damage.');
        }
        if (type === 'dark') {
            available('Moon Spirit','Attacker','×1.3 damage for Dark moves.');
            available('Chilled Moon','Attacker','Grants Dark STAB.');
            available('Dark Aura','Either','Boosts all active Pokémon’s Dark moves by ×4/3.');
            available('Justified','Defender','Raises Attack +1 when hit by a damaging Dark move.');
            available('Rattled','Defender','Raises Speed +1 on damaging Bug/Ghost/Dark hit.');
            available('Heavy Metal','Defender','Halves incoming Ghost and Dark damage.');
            available('Light Metal','Defender','Doubles incoming Ghost and Dark damage.');
        }
        if (type === 'ghost') {
            available('Ghostlight','Attacker','20% paralysis chance on damaging Ghost moves, once per move.');
            available('Rattled','Defender','Raises Speed +1 on damaging Bug/Ghost/Dark hit.');
            available('Heavy Metal','Defender','Halves incoming Ghost and Dark damage.');
            available('Light Metal','Defender','Doubles incoming Ghost and Dark damage.');
        }
        if (type === 'bug') {
            available('Dragonfly','Attacker','Bug damaging moves become Dragon ×1.2.');
            available('Rattled','Defender','Raises Speed +1 on damaging Bug/Ghost/Dark hit.');
        }
        if (type === 'fairy') {
            available('Lunar Affinity','Attacker','Grants Fairy STAB and ×1.2 Fairy damage.');
            available('Lunar Hope','Attacker','×1.5 Fairy damage at or below one-third HP.');
            available('Heart in the Stars','Attacker','×1.2 damage for Fairy/Rock moves during Gravity.');
            available('Scrap Taker','Attacker','Fairy hits Steel super effectively instead of resisted.');
            available('Dragonfruit','Attacker','Fairy damaging moves become Dragon ×1.2.');
            available('Transmogrify','Attacker','Fairy damaging moves become Dragon (no bonus).');
            available('Fairy Aura','Either','Boosts all active Pokémon’s Fairy moves by ×4/3.');
            available('Soothing Presence','Defender','Absorbs Fairy attacks and heals 1/4 max HP.');
        }
        if (type === 'psychic') {
            available('Psychic Mind','Attacker','×1.25 damage for Psychic moves.');
            available('Brain Freeze','Attacker','Psychic damage uses Ice effectiveness.');
        }
        if (type === 'poison') {
            available('Draconian Blood','Attacker','Poison damaging moves become Dragon without bonus.');
            available('Poison Absorb','Defender','Nullifies Poison attacks and heals 1/4 max HP.');
        }
        if (type === 'normal') {
            available('Fighting Spirit','Attacker','Normal damaging moves become Fighting with no power bonus.');
            available('Pyromaniac','Attacker','Normal damaging moves become Fire ×1.3.');
            available('Scrappy','Attacker','Normal and Fighting moves can hit Ghost targets.');
        }
        if (type === 'fighting') {
            available('Scrappy','Attacker','Normal and Fighting moves can hit Ghost targets.');
        }
        if (type === 'flying') {
            available('Gale Wings','Attacker','+1 priority for Flying moves at full HP.');
            available('Slipstream','Attacker','+1 priority for Flying moves under own Tailwind.');
        }
    } else if (type === 'flying') {
        available('Slipstream','Attacker','+1 priority for Flying moves under own Tailwind.');
    }
    if (type === 'poison' && status) available('Corrosion','Attacker','Can poison Steel and Poison targets.');

    // General offensive / category / stat / utility interactions
    if (damaging && !fixedDmg) {
        available('All-Out Melee','Attacker','×1.3 damage on all damaging moves; costs 10% max HP.');
        available('Courageous','Attacker','First use of each damaging move slot per battle ×1.3.');
        available('Analytic','Attacker','×1.3 damage when acting last or against a switching target.');
        available('Speed Force','Attacker','×1.2 damage if acting before target.');
        available('Stall','Attacker','×1.3 damage when acting last after another Pokémon moved.');
        available('Stakeout','Attacker','×2 damage against a target that switched in this turn.');
        available('Neuroforce','Attacker','×1.25 damage on super-effective hits.');
        available('Fatal Precision','Attacker','Super-effective damaging moves never miss and deal ×1.2.');
        available('Ancestral Flame','Attacker','Allied faint primes next damaging move for ×1.5.');
        available('Dragonslayer','Attacker','Treats Dragon defensive typing as ×2 weakness.');
        available('Exploit Weakness','Attacker','Against statused target, uses lower of Def/SpD.');
        available('Minion Control','Attacker','Single-target damaging moves strike a second time at 25% damage.');
        available('Multi-Headed','Attacker','Single-target damaging moves strike a second time at 25% damage.');
        available('Parental Bond','Attacker','Eligible single-target moves hit a second time at 25% damage.');
        available('Nature\'s Leech','Attacker','Heals 1/6 of actual damage dealt.');
        available('Venerated Wrath','Attacker','Nonvolatile status boosts higher offensive stat ×1.5.');
        available('Super Luck','Attacker','Raises critical-hit ratio by +1 stage.');
        available('Ambush','Attacker','First successful damaging attack is a guaranteed crit once per battle.');
        available('Predator','Attacker','Ignores evasion; +20% crit rate against targets below half HP.');
        available('Infiltrator','Attacker','Bypasses opposing Substitute and screens.');
        available('Mold Breaker','Attacker','Ignores eligible opposing defensive abilities and passives.');
        available('Unaware','Either','Ignores opposing stat stages during damage calculation.');
        available('Hardcore Rock','Attacker','Damaging hits: 15% poison, 15% paralysis, 70% none.');
        available('Electromagnetic Pinball','Attacker','Damaging moves gain +20% flinch chance; flinch resets positive stages.');
        available('Filter','Defender','Reduces incoming super-effective damage by 25%.');
        available('Solid Rock','Defender','Reduces incoming super-effective damage by 25%.');
        available('Prism Armor','Defender','Reduces incoming super-effective damage by 25%.');
        available('Overstuffed','Defender','Reduces incoming super-effective damage by 25%.');
        available('Multiscale','Defender','Halves incoming damage at full HP.');
        available('Shadow Shield','Defender','Halves incoming damage at full HP.');
        available('Phantom','Defender','First direct hit after switch-in deals 15% less damage.');
        available('Exposed Core','Defender','Takes ×1.25 direct incoming damage.');
        if (cat === 'physical') {
            available('Huge Power','Attacker','Doubles Attack.');
            available('Pure Power','Attacker','Doubles Attack.');
            available('Hustle','Attacker','Attack ×1.5; physical move accuracy ×0.8.');
            available('Guts','Attacker','Attack ×1.5 while statused; ignores burn Attack penalty.');
            available('Toxic Boost','Attacker','Physical damage ×2 while poisoned.');
            available('Relentless','Attacker','+1 priority on physical damaging moves.');
            available('Magical Fists','Attacker','Ordinary physical moves use SpA against Defense.');
            if (!['body press','foul play'].includes(name)) available('Spirit Bulwark','Attacker','Uses floor(0.75 × unmodified SpD) instead of Attack for ordinary physical moves.');
            available('Fur Coat','Defender','Doubles Defense against physical moves.');
            available('Petroleum Jelly','Defender','Doubles incoming physical damage.');
        }
        if (cat === 'special') {
            available('Solar Power','Attacker','SpA ×1.5 in sunlight (1/8 HP recoil per turn).');
            available('Flare Boost','Attacker','Special damage ×1.5 while burned.');
            available('Determination','Attacker','SpA ×1.5 while statused; ignores Frostbite penalty.');
            available('Bustle','Attacker','SpA ×1.5; special move accuracy ×0.8.');
            available('Ricochet','Attacker','Missed special move has 50% chance to rebound for half max roll.');
            available('Ice Scales','Defender','Halves incoming special damage.');
            available('Guardian Coat','Defender','Halves incoming special damage.');
            available('Petroleum Jelly','Defender','Halves incoming special damage.');
            available('Rainbow Scales','Defender','Incoming special damage ×0.7.');
        }
    }
    if (tags.has('self-stat-reduction') || tags.has('self-stat-changes') || ['close combat','superpower','v create','hammer arm','dragon ascent','overheat','leaf storm','draco meteor','psycho boost','fleur cannon','clanging scales','ice hammer'].includes(name)) {
        available('Tactical Retreat','Attacker','Triggers switching when own moves reduce own stats.');
        available('Contrary','Attacker','Reverses self stat-stage reductions into boosts.');
    }

    const eligible = ['blue moon','smite','floaty fall','splishy splash','buzzy buzz','sizzly slide'];
    const excluded = ['meteor crash','royal stinger','yggdrasil force','boiling fangs','transmute','feeding frenzy','hearth bloom','pitaya lancer','toxic needles','bravado','petal slash'];
    if (damaging && eligible.includes(name) && !excluded.includes(name)) available('Sheer Force','Attacker','×1.3 damage; removes eligible secondary effects (approved move ruling).');
    if (damaging && info.secondary) {
        const [chance, effect, target] = info.secondary;
        if (!excluded.includes(name) && !eligible.includes(name)) available('Sheer Force','Attacker','×1.3 damage; removes eligible secondary effects.');
        available('Serene Grace','Attacker',`${effect}: ${chance}% → ${Math.min(100,chance*2)}% (if eligible).`);
        available('Bad Luck','Attacker',`${effect}: ${chance}% → ${Math.max(chance, Math.min(50, chance + 10))}% (+10pp capped at 50%).`);
        if (effect.includes('poison')) available('Neurotoxin','Attacker','Converts poison secondary into paralysis at the same chance.');
        if (target !== 'self') available('Shield Dust','Defender','Prevents the incoming secondary effect: '+effect+'.');
    }
    if (info.variable && !rows.some(r=>r.name==='Technician') && !['hex','venoshock','facade'].includes(name)) available('Technician','Attacker','Conditional: ×1.5 only if evaluated base power is 60 or less.');
    if (Number(m.accuracy) > 0 && !tags.has('accuracy-bypass')) {
        available('No Guard','Either','Bypasses normal accuracy checks; other immunities and restrictions remain.');
        available('Echolocate','Attacker','Ignores evasion, accuracy drops and external accuracy modifiers.');
        if (Number(m.accuracy) < 100) available('Compound Eyes','Attacker',`Base accuracy ${m.accuracy}% → ${Math.min(100,Math.round(m.accuracy*130)/100)}% before other modifiers.`);
    }
    return rows;
}
export function additiveOffense(bonuses) { return 1 + bonuses.reduce((sum, multiplier) => sum + multiplier - 1, 0); }

export function mergeMoves(reg, cached = []) {
    const map = new Map();
    for (const m of cached) if (m?.name) map.set(clean(m.name), m);
    for (const m of reg?.moves || []) if (m?.name) {
        const key = clean(m.name), base = map.get(key) || {};
        const fields = Object.fromEntries(Object.entries(m).filter(([k,v]) => v != null && v !== 'Unresolved'));
        map.set(key, {...base, ...fields, catalogOnly: !m.effect && !!base.catalogOnly, tags: [...new Set([...(base.tags || []), ...(m.tags || [])])]});
    }
    for (const [rule, tag] of [['horn','horn'],['piercing','piercing'],['drilling','drilling'],['slicingAdditions','slicing']]) {
        for (const name of reg?.rules?.[rule] || []) {
            const key = clean(name), m = map.get(key);
            if (m) map.set(key, {...m, tags: [...new Set([...(m.tags || []), tag])]});
        }
    }
    for (const [key, m] of map) map.set(key, classifyMove(m));
    return map;
}

export function findMoves(reg, cached, input, filter = 'All') {
    const all = [...mergeMoves(reg, cached).values()].sort((a, b) => a.name.localeCompare(b.name));
    const q = clean(input);
    const pred = {
        All: () => true,
        Original: (m) => m.classification === 'mega-verse-original',
        Modified: (m) => m.classification === 'official-modified',
        Tagged: (m) => Array.isArray(m.tags) && m.tags.length > 0,
        Canon: (m) => m.classification === 'official-baseline',
    };
    const list = all.filter(pred[filter] || pred.All);
    if (!q) return list;
    const exactHit = list.filter((m) => clean(m.name) === q);
    const others = list.filter((m) => {
        if (exactHit.includes(m)) return false;
        return [m.name, m.type, m.category, ...(m.tags || []), m.effect || ''].some((v) =>
            clean(v).includes(q),
        );
    });
    return [...exactHit, ...others];
}

export function moveLine(m) {
    const bp = m.power ? m.power + ' BP' : clean(m.category) === 'status' ? '' : '\u2014 BP';
    const acc = m.accuracy ? m.accuracy + '%' : '\u2014';
    const prio = m.priority ? (m.priority > 0 ? '+' + m.priority : m.priority) + ' prio' : '';
    const tags = m.tags?.length ? '[' + m.tags.join(', ') + ']' : '';
    return [m.name, m.type, m.category, bp, acc, prio, tags, m.effect]
        .filter(Boolean)
        .join(' \u00b7 ');
}
