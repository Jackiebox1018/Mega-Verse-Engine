import { clean, resolved, moveInteractions, moveConditions, additiveOffense, resolveAbility } from './dex.js';

export function abilityOptions(value) {
    return [
        ...new Set(
            (Array.isArray(value) ? value : [value])
                .flatMap((v) => String(v || '').split(/\s*\/\s*|\s+or\s+|\s*,\s*/i))
                .map((v) => v.replace(/^HA\s+/i, '').replace(/\s*\([^)]*\)\s*/g, '').trim())
                .filter((v) => v && !/^(none|pending|unspecified|\u2014)$/i.test(v)),
        ),
    ];
}

const DIRECT_OFFENSIVE = new Set([
    'Sharpness',
    'Mighty Horn',
    'Impale',
    'Punk Rock',
    'Amplifier',
    'Tough Claws',
    'Big Pecks',
    'Strong Jaw',
    'Iron Fist',
    'Mega Launcher',
    'Power Core',
    'Reckless',
    'Cloudburst',
    'Sheer Force',
    'Rocky Exterior',
    'Moon Spirit',
    'Earthbound',
    'Frozen Soul',
    'Psychic Mind',
    'Steelworker',
    'Transistor',
    'Water Bubble',
    'Pressurized Bubble',
    'All-Out Melee',
]);

export function synergy(m, main, passive, registry) {
    const slots = [...new Set([...abilityOptions(main), ...abilityOptions(passive)].filter(Boolean))];
    const known = slots.filter((n) => resolveAbility(registry, n));
    const has = (n) => known.some((x) => clean(x) === clean(n));
    const rows = moveInteractions(m, registry).filter((r) => ['Attacker', 'Either'].includes(r.role) && has(r.name));
    const notes = [],
        bonuses = [];
    const name = clean(m.name),
        type = clean(m.type),
        damaging = ['physical', 'special', 'adaptive'].includes(clean(m.category)),
        tags = new Set(m.tags || []),
        info = moveConditions(m);
    const ordinary = damaging && !tags.has('ohko') && !tags.has('z-move') && !info.fixed;

    if (ordinary) {
        for (const r of rows) {
            const match = r.effect.match(/^\u00d7(\d+(?:\.\d+)?) damage/);
            if (match && DIRECT_OFFENSIVE.has(r.name)) bonuses.push({ name: r.name, value: Number(match[1]) });
        }
    }
    if (
        ordinary &&
        has('Technician') &&
        rows.some((r) => r.name === 'Technician') &&
        !info.variable &&
        typeof m.power === 'number' &&
        m.power > 0 &&
        m.power <= 60
    ) {
        bonuses.push({ name: 'Technician', value: 1.5 });
    }
    if (ordinary && has('Technician') && name === 'aero shot') {
        notes.push('Technician: boosts 60 BP (no Tailwind) by \u00d71.5, not 90 BP under own Tailwind.');
    }
    if (ordinary) {
        for (const [n, t] of [
            ['Overgrow', 'grass'],
            ['Blaze', 'fire'],
            ['Torrent', 'water'],
            ['Swarm', 'bug'],
        ]) {
            if (has(n) && type === t) notes.push(n + ': \u00d71.5 at or below one-third HP.');
        }
        if (has('Adaptability')) notes.push('Adaptability: increases STAB from \u00d71.5 to \u00d72 if move matches user typing.');
        if (has('Tinted Lens')) notes.push('Tinted Lens: doubles resisted damage; target typing required.');
        if (has('Abyssal Hunter')) notes.push('Abyssal Hunter: \u00d71.5 damage against Water-type targets; target typing required.');
        if (has('Merciless')) notes.push('Merciless: guaranteed critical hit against poisoned or badly poisoned targets only.');
        if (has('Sniper')) notes.push('Sniper: critical hits deal \u00d72.25 rather than \u00d71.5; critical immunity still applies.');
        for (const [n, t] of [
            ['Aerilate', 'Flying'],
            ['Pixilate', 'Fairy'],
            ['Refrigerate', 'Ice'],
            ['Galvanize', 'Electric'],
            ['Dragonize', 'Dragon'],
        ]) {
            if (has(n) && type === 'normal')
                notes.push(n + ': eligible Normal move becomes ' + t + '; consult registry for bonus and exceptions.');
        }
    }
    if (rows.some((r) => r.name === 'Sheer Force') && rows.some((r) => r.name === 'Serene Grace')) {
        notes.push('Conflict: Sheer Force removes eligible secondary effects; Serene Grace cannot double a removed effect.');
    }
    if (has('Long Reach') && tags.has('contact')) {
        const i = bonuses.findIndex((b) => b.name === 'Tough Claws');
        if (i >= 0) bonuses.splice(i, 1);
        notes.push('Contact-dependent interactions require resolution with Long Reach; combined multiplier withheld.');
    }
    const uncertain = has('Long Reach') && tags.has('contact');
    return {
        rows,
        notes,
        bonuses,
        multiplier: uncertain ? null : additiveOffense(bonuses.map((b) => b.value)),
        unknown: slots.filter((n) => !known.includes(n)),
    };
}

// Separate confirmed slots (fixed non-byMain passives, single-main forms) from candidate slots for context injection.
export function splitRowAbilities(row) {
    const confirmed = [],
        candidates = [];
    if (row.base) {
        const p = resolved(row);
        const mainChoices = [...(p.main || []), ...(p.hidden ? [p.hidden] : [])].filter(Boolean);
        if (mainChoices.length === 1) confirmed.push(mainChoices[0]);
        else candidates.push(...mainChoices);
        const passChoices = (row.passives || []).filter(Boolean);
        if (passChoices.length === 1 && !row.byMain) confirmed.push(passChoices[0]);
        else candidates.push(...passChoices);
    } else {
        const mainChoices = abilityOptions(row.main);
        const passChoices = abilityOptions(row.passive);
        if (mainChoices.length === 1) confirmed.push(mainChoices[0]);
        else candidates.push(...mainChoices);
        if (passChoices.length === 1) confirmed.push(passChoices[0]);
        else candidates.push(...passChoices);
    }
    const confSet = new Set(confirmed.map(clean));
    return {
        confirmed: [...new Set(confirmed)],
        candidates: [...new Set(candidates.filter((n) => !confSet.has(clean(n))))],
    };
}

export function evaluateContextSynergy(m, row, registry) {
    const { confirmed, candidates } = splitRowAbilities(row);
    const allRows = moveInteractions(m, registry).filter((r) => r.name !== 'Battle Armor');
    const confSet = new Set(confirmed.map(clean));
    const candSet = new Set(candidates.map(clean));

    const confSyn = confirmed.length ? synergy(m, confirmed, [], registry) : { rows: [], notes: [], bonuses: [], multiplier: 1 };
    const confirmedParts = [];
    if (confSyn.bonuses.length && confSyn.multiplier !== null) {
        const label =
            confSyn.bonuses.length > 1
                ? 'Rule 6 \u00d7' + confSyn.multiplier.toFixed(2) + ' (' + confSyn.bonuses.map((b) => b.name + ' \u00d7' + b.value).join(' + ') + ')'
                : confSyn.bonuses[0].name + ' \u00d7' + confSyn.bonuses[0].value;
        confirmedParts.push(label);
    }
    const bonusNames = new Set(confSyn.bonuses.map((b) => b.name));
    for (const r of confSyn.rows) {
        if (!bonusNames.has(r.name)) confirmedParts.push(r.name + ': ' + r.effect);
    }
    for (const r of allRows) {
        if (r.role === 'Defender' && confSet.has(clean(r.name))) {
            confirmedParts.push(r.name + ' (def): ' + r.effect);
        }
    }

    const conditionalParts = [];
    for (const n of confSyn.notes) conditionalParts.push(n);
    for (const r of allRows) {
        if (!candSet.has(clean(r.name))) continue;
        const tag = r.role === 'Defender' ? ' (if def ' + r.name + ')' : ' (if ' + r.name + ')';
        conditionalParts.push(r.effect + tag);
    }
    if (candidates.length) {
        const candSyn = synergy(m, candidates, [], registry);
        for (const n of candSyn.notes) {
            if (!conditionalParts.includes(n)) conditionalParts.push('If active \u2014 ' + n);
        }
    }

    return {
        form: row.form,
        confirmed: [...new Set(confirmedParts)],
        conditional: [...new Set(conditionalParts)],
    };
}

// Independent descriptive dimensions, not a competitive viability score.
export function analyzeMove(m, main, passive, registry, stats, types = []) {
    const x = synergy(m, main, passive, registry),
        category = clean(m.category),
        name = clean(m.name);
    const tags = new Set(m.tags || []),
        info = moveConditions(m),
        groups = [];
    const damaging = ['physical', 'special'].includes(category);
    if (x.bonuses.length && x.multiplier !== null) groups.push('Direct offensive bonus');
    if (x.notes.length || x.rows.some((r) => !x.bonuses.some((b) => b.name === r.name)))
        groups.push('Conditional / other ability interaction');
    if (category === 'status') groups.push('Utility / status');
    const unusual =
        info.fixed ||
        tags.has('ohko') ||
        tags.has('z-move') ||
        ['body press', 'foul play', 'psyshock', 'psystrike', 'secret sword'].includes(name) ||
        category === 'adaptive';
    if (unusual) groups.push('Special damage mechanics \u2014 review');
    else if (damaging && Array.isArray(stats) && Number.isFinite(stats[1]) && Number.isFinite(stats[3])) {
        const own = stats[category === 'physical' ? 1 : 3],
            other = stats[category === 'physical' ? 3 : 1];
        groups.push(
            own >= other * 1.2
                ? 'Stronger offensive stat'
                : other >= own * 1.2
                  ? 'Weaker offensive stat'
                  : 'Comparable offensive stats',
        );
    }
    if (damaging && Array.isArray(types) && types.some((t) => clean(t) === clean(m.type)))
        groups.push('Native STAB type');
    if (!groups.length) groups.push('Other / not classified');
    return { ...x, groups };
}
