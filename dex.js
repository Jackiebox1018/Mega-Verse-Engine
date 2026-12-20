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
