// Files contain data only. No user query or imported text is ever interpolated into a URL.
export const clean = (s) =>
    String(s ?? '')
        .replaceAll('♀', ' f')
        .replaceAll('♂', ' m')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f’.']/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
export const title = (s) =>
    s
        .split('-')
        .map((w) => w[0]?.toUpperCase() + w.slice(1))
        .join(' ');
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
              .map(([a, p]) => a + ' → ' + p)
              .join(' · ')
        : r.passives.join(' or ') + (r.condition ? ' (' + r.condition + ')' : '');
export const summary = (rows) => rows.map((r) => r.form + ' — ' + label(r)).join('\n');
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
        throw Error('PokéAPI record mismatch');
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
export function reference(data, old = true) {
    const p = old && data.gen7 ? data.gen7 : data.current;
    return (
        'PokéAPI · ' +
        (p === data.gen7 ? 'Gen VII estimate' : 'current') +
        ' · ' +
        data.name +
        ' · ' +
        p.types.join('/') +
        ' · ' +
        p.values.join('/') +
        ' (BST ' +
        p.total +
        ') · ' +
        p.abilities.join(', ')
    );
}

// Schema 2 holds a Gen VII snapshot plus a sparse override for each Alola form.
const allTypes = new Set(
    'Normal Fire Water Grass Electric Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy'.split(
        ' ',
    ),
);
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
    requirePack(numbers.size === 403, 'regional coverage');
    for (const r of data.records)
        for (const p of [r.base, resolved(r)])
            requirePack(
                p.evo.every(([n]) => n !== r.form && names.has(n)),
                r.form + ' evolution target',
            );
    return data;
}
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
export const evoLabel = (pair) => pair[0] + ' · ' + pair[1];
export function alolaLine(r) {
    if (!r.base) return summary([r]);
    const p = resolved(r);
    return [
        'UBS/UFM',
        r.form,
        p.types.join('/'),
        p.stats.join('/') + ' (BST ' + bst(p) + ')',
        'Main ' + p.main.join(' or ') + (p.hidden ? ' · HA ' + p.hidden : ''),
        'Passive ' + (label(r) || 'none assigned'),
        p.growth + ' growth',
        ...p.evo.map(evoLabel),
        r.review || '',
    ]
        .filter(Boolean)
        .join(' · ');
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
                issues.push('Check Lycanroc’s three forms.');
            continue;
        }
        const m = e.content.match(
            /^\[UBS\/UFM \| ALOLA #(\d+) \| APPROVED\]\r?\nExact form: (.+?)\. Fixed passive: ([^.]+)\./,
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
        if (expected !== m[3]) issues.push(m[2] + ' · pack ' + expected + ' / book ' + m[3]);
    }
    for (let i = 9950001; i <= 9950218; i++) if (!seen.has(i)) issues.push('Missing or disabled UID ' + i);
    return issues;
}
