import { clean, resolved, resolveAbility, mergeMoves, moveLine, moveInteractions } from './dex.js';

export const slot = 'mve_ubsufm_reference';
const tokens = (s) => (s ? Math.ceil(new TextEncoder().encode(s).length / 4) : 0);
const header =
    '[UBS/UFM reference only. Use the exact current form. Choose one main; fixed passive is separate. Add eligible offense bonuses once. No grants or actions. Base HP/Atk/Def/SpA/SpD/Spe.]';
const prefix = new Set(
    'mega redux totem venerated partner alolan kantonian galarian paldean hisuian primal gigantamax dynamax'.split(
        ' ',
    ),
);
const nameOf = (x) => clean(x);
const ready = (r) =>
    !(
        r.focus === false ||
        ['Archive', 'Pending'].includes(r.bucket) ||
        r.passive === 'Pending' ||
        r.main === 'Pending' ||
        r.types === 'Unspecified' ||
        r.form === 'Elgyem' ||
        r.form === 'Redux Petreon'
    );

function line(r, detailed) {
    const p = r.base ? resolved(r) : r;
    const types = r.base ? p.types.join('/') : r.types;
    const main = r.base ? p.main.join(' or ') + (p.hidden ? ' or HA ' + p.hidden : '') : r.main;
    const passive = r.base
        ? r.byMain
            ? 'depends on main'
            : r.passives.join(' or ') || (r.proposal ? 'unassigned' : 'none')
        : r.passive;
    const tag = r.group === 'Totem' ? ' [trial boss only]' : r.bucket === 'NPC' ? ' [NPC only]' : '';
    const stats =
        detailed && p.stats && r.form !== 'Zygarde' && r.form !== 'Aegislash' ? p.stats.join('/') : '';
    // The render path intentionally cannot serialize chat, notes, sources, proposals, routes or stone locations.
    let rule = r.mechanic;
    if (!rule && detailed && r.effect && r.passives?.length) {
        const sentence = r.effect.split(/(?<=[.!?])\s+/)[0];
        if (sentence.length <= 180 && !/trial|totem|owner|propos|review|UID|Mega |story/i.test(sentence))
            rule = sentence;
    }
    const value = [r.form + tag, types, stats, 'Main ' + main, 'Passive ' + passive, rule]
        .filter(Boolean)
        .join(' \u00b7 ');
    return /[<>{}|\x00-\x1f]/.test(value) ? '' : value;
}

function rowAbilityNames(r) {
    const names = [];
    if (r.base) {
        const p = resolved(r);
        if (Array.isArray(p.main)) names.push(...p.main);
        if (p.hidden) names.push(p.hidden);
        if (Array.isArray(r.passives)) names.push(...r.passives);
    } else {
        for (const field of [r.main, r.passive]) {
            if (!field || field === 'Pending' || field === 'None') continue;
            for (const part of String(field).split(/\s+or\s+|\s*\/\s*|\s*,\s*/i)) {
                const cleaned = part
                    .replace(/^HA\s+/i, '')
                    .replace(/\s*\([^)]*\)\s*/g, '')
                    .trim();
                if (cleaned) names.push(cleaned);
            }
        }
    }
    return names;
}

function injectableAbility(a) {
    if (!a || !a.definition) return false;
    if (a.classification === 'retired-migration-only') return false;
    if (a.classification === 'official-baseline' && !a.definition) return false;
    const st = String(a.implementation_status || '');
    if (st.includes('deferred') || st === 'retired') return false;
    if (a.definition.length > 260) return false;
    return !/[<>{}|\x00-\x1f]/.test(a.definition);
}

let previous, index;
export function registry(pack) {
    if (!['Alola 0.5', 'Alola 0.6 RC1'].includes(pack?.edition)) return null;
    if (pack === previous) return index;
    const names = new Map(),
        aliases = new Map();
    let longest = 0;
    function add(key, r) {
        const q = nameOf(key);
        if (!q) return;
        longest = Math.max(longest, q.split(' ').length);
        if (aliases.has(q) && aliases.get(q) !== r) aliases.set(q, null);
        else aliases.set(q, r);
    }
    for (const r of [...pack.records, ...pack.special, ...pack.localForms]) {
        const row = ready(r) ? r : null;
        if (row) names.set(r.form, r);
        add(r.form, row); // Suppress the shorter base name even when the exact profile is unavailable.
        if (r.form.startsWith('Redux Mega ')) add('Mega Redux ' + r.form.slice(11), row);
        if (r.form.endsWith(' \u00b7 Venerated')) add('Venerated ' + r.form.split(' \u00b7')[0], row);
        const lycan = r.form.match(/^Lycanroc (Midday|Dusk|Midnight)$/);
        if (lycan) add(lycan[1] + ' Lycanroc', row);

        if (r.form === 'Wishiwashi School') add('School Wishiwashi', row);
        if (r.form === 'Wishiwashi Solo') add('Solo Wishiwashi', row);
        if (r.form === 'Greninja') add('Battle Bond Greninja', null);
        if (r.form === 'Greninja') add('Deemo Greninja', null);
        if (r.form === 'Decidueye') add('Alolan Decidueye', row);
        if (r.form === 'Wishiwashi School') add('School Form Wishiwashi', row);
        if (r.form.startsWith('Totem Alolan ')) add(r.form.replace('Alolan ', ''), row);
        if (r.form.startsWith('Alolan ')) add(r.form.slice(7) + ' Alola', row);
    }
    for (const base of [
        'Raichu',
        'Persian',
        'Ninetales',
        'Sandslash',
        'Raticate',
        'Dugtrio',
        'Golem',
        'Muk',
        'Exeggutor',
        'Marowak',
        'Beheeyem',
    ]) {
        add('ordinary ' + base, names.get('Kantonian ' + base) || names.get(base));
    }
    for (const q of [
        'Mega Charizard',
        'Mega Mewtwo',
        'Mega Eevee G',
        'Mega Raichu',
        'Mega Lycanroc',
        'Hisuian Decidueye',
        'Totem sized',
        'Ash Greninja',
    ])
        add(q, null);
    previous = pack;
    return (index = { names, aliases, longest });
}

export function mentions(idx, text) {
    const words = nameOf(
        String(text || '')
            .slice(-12000)
            .replace(/https?:\/\/\S+|\x60\x60\x60[\s\S]*?\x60\x60\x60/g, ' '),
    ).split(' ');
    const result = [];
    for (let i = 0; i < words.length; ) {
        let end = Math.min(i + idx.longest, words.length),
            key;
        for (; end > i; end--) {
            key = words.slice(i, end).join(' ');
            if (idx.aliases.has(key)) break;
        }
        if (end === i) {
            i++;
            continue;
        }
        const row = idx.aliases.get(key);
        if (
            row &&
            !prefix.has(words[i - 1]) &&
            !(words[i - 1] === 'sized' && words[i - 2] === 'totem') &&
            !(row.form === 'Beheeyem' && key === 'beheeyem') &&
            !(row.form === 'Rotom' && ['dex', 'pokedex', 'powers', 'power'].includes(words[end]))
        )
            result.push(row.form);
        i = end;
    }
    return result;
}

export function maxTokens(maxContext = 0) {
    return maxContext > 0 ? Math.max(1, Math.floor(maxContext / 2)) : 0;
}

export function build(pack, chat, prefs, maxContext = 0, abilityReg = null, moveReg = null, cachedMoves = []) {
    const idx = registry(pack);
    const cap = maxTokens(maxContext);
    const budget = cap > 0 ? Math.min(prefs.limit, cap) : prefs.limit;
    const result = { text: '', used: [], abilities: [], moves: [], skipped: [], size: 0, budget };
    if (!idx) return result;
    const candidates = new Set(prefs.pins);
    if (prefs.depth) {
        const messages = [];
        for (let i = chat.length - 1; i >= 0 && messages.length < prefs.depth; i--) {
            const x = chat[i];
            if (!x?.is_system && !x?.extra?.tool_invocations && typeof x?.mes === 'string') messages.push(x);
        }
        for (const m of messages) for (const n of mentions(idx, m.mes)) candidates.add(n);
    }
    const includedRows = [];
    for (const name of candidates) {
        const row = idx.names.get(name);
        if (!row) continue;
        let included = false;
        if (result.used.length < 4)
            for (const detailed of [true, false]) {
                const profile = line(row, detailed);
                if (!profile) continue;
                const proposal = (result.text || header) + '\n' + profile;
                const size = tokens(proposal);
                if (size > budget) continue;
                result.text = proposal;
                result.size = size;
                result.used.push(name);
                includedRows.push(row);
                included = true;
                break;
            }
        if (!included) result.skipped.push(name);
    }
    if (abilityReg && includedRows.length) {
        const seenAb = new Set();
        for (const row of includedRows) {
            for (const abName of rowAbilityNames(row)) {
                const entry = resolveAbility(abilityReg, abName);
                if (!injectableAbility(entry) || seenAb.has(entry.name)) continue;
                seenAb.add(entry.name);
                const abLine = 'Ability \u00b7 ' + entry.name + ': ' + entry.definition;
                const proposal = result.text + '\n' + abLine;
                const size = tokens(proposal);
                if (size > budget) continue;
                result.text = proposal;
                result.size = size;
                result.abilities.push(entry.name);
            }
        }
    }
    if (prefs.depth && moveReg) {
        const recent = chat.filter(x => !x?.is_system && !x?.extra?.tool_invocations && typeof x?.mes === 'string').slice(-prefs.depth);
        const words = ' ' + clean(recent.map(x => x.mes).join(' ').slice(-12000)) + ' ';
        for (const m of mergeMoves(moveReg, cachedMoves).values()) {
            if (result.moves.length >= 4) break;
            if (!words.includes(' ' + clean(m.name) + ' ')) continue;
            const relevant = moveInteractions(m, abilityReg).filter(r => result.abilities.includes(r.name) && r.name !== 'Battle Armor');
            const line = 'Move · ' + moveLine(m) + (relevant.length ? ' · Potential interactions: ' + relevant.map(r => r.name + ' (' + r.role + '): ' + r.effect).join('; ') + '. Rule 6: independent offensive bonuses add once.' : '');
            if (line.length > 900 || /[<>{}|\x00-\x1f]/.test(line)) continue;
            const proposal = (result.text || header) + '\n' + line;
            const size = tokens(proposal);
            if (size > budget) continue;
            result.text = proposal; result.size = size; result.moves.push(m.name);
        }
    }
    return result;
}

export function scope(ctx) {
    const id = ctx.chatId ?? ctx.getCurrentChatId?.();
    const owner = ctx.groupId
        ? ['group', ctx.groupId]
        : ['character', ctx.characters?.[ctx.characterId]?.avatar];
    return id && owner[1] ? 'MVE.context.5.' + JSON.stringify([...owner, id]) : null;
}

export function settings(ctx, pack) {
    const key = scope(ctx);
    let data;
    try {
        data = key && JSON.parse(ctx.accountStorage.getItem(key));
    } catch {
        data = null;
    }
    const pins = Array.isArray(data?.pins) ? data.pins : [];
    const idx = registry(pack);
    const rawLimit = Number(data?.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.floor(rawLimit) : 300;
    return {
        enabled: data?.enabled === true && !!idx,
        depth: [0, 1, 2, 4].includes(data?.depth) ? data.depth : 2,
        limit,
        pins: [...new Set(pins.filter((n) => idx?.names.has(n)))].slice(0, 3),
    };
}

export function clear(ctx) {
    if (ctx.extensionPrompts?.[slot]) delete ctx.extensionPrompts[slot];
}

export function install(getContext, getPack, getAbilities, getMoves, getCachedMoves) {
    const ctx = getContext();
    const events = ctx.eventTypes || ctx.event_types;
    for (const name of ['GENERATION_STARTED', 'GENERATION_STOPPED', 'GENERATION_ENDED', 'CHAT_CHANGED']) {
        if (events[name]) ctx.eventSource.on(events[name], () => clear(getContext()));
    }
    globalThis.mveAlolaInject = (chat, maxContext, _abort, type) => {
        const c = getContext();
        clear(c);
        if (
            !['normal', 'continue', 'swipe', 'regenerate', 'group_chat', undefined, ''].includes(type) ||
            !scope(c)
        )
            return;
        try {
            const pack = getPack();
            const prefs = settings(c, pack);
            if (!prefs.enabled) return;
            const abReg = getAbilities ? getAbilities() : null;
            const data = build(pack, chat, prefs, maxContext, abReg, getMoves?.(), getCachedMoves?.() || []);
            // In-chat system at depth one, excluded from World Info scanning.
            if (data.text) c.setExtensionPrompt(slot, data.text, 1, 1, false, 0);
        } catch {
            clear(c);
            console.warn('MVE skipped context. Check the Alola pack in Storage.');
        }
    };
}
