import { clean, resolved, resolveAbility, mergeMoves, moveLine, moveConditions, additiveOffense } from './dex.js';
import { evaluateContextSynergy } from './synergy.js';
import { resolveRedux } from './learnsets.js';

export const slot = 'mve_ubsufm_reference';
const tokens = (s) => (s ? Math.ceil(new TextEncoder().encode(s).length / 4) : 0);
const header =
    '[UBS/UFM reference only. Use exact current form. One main + separate fixed passive (main resolves before passive on simultaneous triggers). Offense Rule: add eligible independent offense bonuses once. Confirmed vs conditional/unknown state separated. Informational only; no grants or actions. Base HP/Atk/Def/SpA/SpD/Spe.]';
const prefix = new Set(
    'mega redux totem venerated partner alolan kantonian galarian paldean hisuian primal gigantamax dynamax'.split(
        ' ',
    ),
);

// Single-word moves that overlap with ordinary English RP prose require a battle cue before injecting.
const AMBIGUOUS_SINGLE_WORD_MOVES = new Set(
    (
        'absorb acid agility assist attract barrage barrier belch bide bind bite blizzard block bounce brine ' +
        'bubble captivate celebrate charge charm chatter clamp coil confide confusion constrict conversion ' +
        'copycat counter covet crunch curse cut defog detect dig disable discharge dive embargo ember encore ' +
        'endeavor endure eruption explosion facade feint fissure flail flash fling fly foresight frustration ' +
        'glare gravity growl growth grudge gust hail harden haze hex howl hurricane hypnosis imprison incinerate ' +
        'inferno infestation ingrain instruct judgment kinesis leer lick lunge magnitude meditate memento ' +
        'metronome mimic minimize mist nightmare outrage overheat payback peck pluck pound powder present ' +
        'protect psychic purify pursuit quash rage recover recycle reflect refresh rest retaliate return revenge ' +
        'reversal roar roost round safeguard scald scratch screech sharpen sing sketch slam slash sludge smog ' +
        'snarl snatch snore soak spark spikes spite splash spore spotlight stomp strength struggle submission ' +
        'substitute surf swagger swallow swift tackle taunt teleport thief thrash thunder tickle torment toxic ' +
        'transform trick uproar waterfall whirlpool whirlwind wish withdraw wrap yawn'
    ).split(' '),
);

// Single-word abilities/passives that overlap with ordinary English prose require a mechanics cue.
const AMBIGUOUS_SINGLE_WORD_ABILITIES = new Set(
    (
        'adaptability aftermath amplifier analytic anticipation battery blaze catastrophe competitive contrary ' +
        'corrosion courageous damp dancer dazzling defeatist defiant deliberation determination download drizzle ' +
        'drought filter fluffy forecast forewarn frisk furnace gluttony gooey guts harvest healer heatproof ' +
        'hospitality hustle hydration illuminate illusion immunity imposter infiltrator inflatable insomnia ' +
        'intimidate juggernaut justified klutz levitate limber lockdown magician merciless minus moody moxie ' +
        'oblivious overcoat overgrow phantom pickpocket pickup plus prankster predator pressure receiver ' +
        'reckless regenerator relentless ricochet rivalry scare schooling scrappy sharpness simple sniper ' +
        'soundproof stall stamina static steadfast stench sturdy swarm symbiosis synchronize technician ' +
        'telepathy torrent trace triage unaware unburden unnerve virus voracious warmonger'
    ).split(' '),
);

const BATTLE_CUE_RE =
    /(?:^| )(?:used|uses|use|using|launched|launches|launch|launching|fired|fires|fire|firing|cast|casts|casting|struck with|strikes with|strike with|attacked with|attacks with|attack with|hit with|hits with|hit by|blocked with|blocks with|block with|dodged|dodges|dodge|unleashed|unleashes|unleash|unleashing|commanded|commands|command|ordered|orders|order|tried|tries|try|trying|went for|goes for|go for|followed up with|follows up with|follow up with|triggered|triggers|trigger|activated|activates|activate|move) ([a-z0-9]+)(?: |$)/g;

const ABILITY_BEFORE_CUE_RE =
    /(?:^| )(?:ability|abilities|passive|passives|trait|what does|what is|how does|how do|does|stack|stacks|stacking|combine|combines|combining|synergy with|proc|procs|procced|trigger|triggers|triggered|activated|activates|activate|ignored by|bypasses|bypassed by|plus) ([a-z0-9]+)(?: |$)/g;

const ABILITY_AFTER_CUE_RE =
    /(?:^| )([a-z0-9]+) (?:ability|passive|trait|do|does|work|works|stack|stacks|stacking|combine|combines|boost|boosts|multiplier|multipliers|bonus|bonuses|proc|procs|trigger|triggers|halve|halves|reduce|reduces|block|blocks|ignore|ignores|prevent|prevents|plus|vs|versus)(?: |$)/g;

// Offense Rule direct offensive ability multipliers for hypothetical standalone combo previews.
const RULE6_OFFENSIVE_POOL = new Map([
    ['sharpness', 1.5],
    ['strong jaw', 1.5],
    ['mega launcher', 1.5],
    ['mighty horn', 1.5],
    ['rocky exterior', 1.5],
    ['steelworker', 1.5],
    ['technician', 1.5],
    ['tough claws', 1.3],
    ['big pecks', 1.3],
    ['sheer force', 1.3],
    ['punk rock', 1.3],
    ['amplifier', 1.3],
    ['impale', 1.3],
    ['power core', 1.3],
    ['analytic', 1.3],
    ['stall', 1.3],
    ['transistor', 1.3],
    ['frozen soul', 1.3],
    ['moon spirit', 1.3],
    ['all out melee', 1.3],
    ['sand force', 1.3],
    ['courageous', 1.3],
    ['psychic mind', 1.25],
    ['neuroforce', 1.25],
    ['iron fist', 1.2],
    ['reckless', 1.2],
    ['cloudburst', 1.2],
    ['earthbound', 1.2],
    ['fatal precision', 1.2],
    ['speed force', 1.2],
    ['catastrophe', 1.2],
    ['thunderous bond', 1.2],
    ['heart in the stars', 1.2],
    ['lunar affinity', 1.2],
    ['water bubble', 2.0],
    ['pressurized bubble', 2.0],
]);


// Custom field conditions auto-linked when mentioned directly or referenced by active abilities/moves.
const CUSTOM_FIELD_RULES = [
    {
        name: 'Eerie Fog',
        triggers: ['eerie fog', 'ethereal rush', 'fog machine', 'low visibility'],
        line:
            'Field · Eerie Fog (Ghost Weather, 5 turns): End of turn, active non-Ghost Pokémon lose 1 stage from each positive stat stage (stops at 0; neutral/negative unchanged). Ghost immune; bypasses stat-drop prevention; does not trigger Contrary/Defiant/Competitive. Cloud Nine/Air Lock suppress. No Ghost boost, accuracy drop, or residual damage; replaces weather, coexists with terrain.',
    },
    {
        name: 'Toxic Terrain',
        triggers: ['toxic terrain', 'toxic surge', 'toxic barrier', 'toxic shell'],
        line:
            'Field · Toxic Terrain (Poison Terrain, 5 turns / 8 Terrain Extender): Grounded Pokémon get 50% ordinary HP recovery (both sides incl. Poison/Steel; Regenerator & Pain Split exempt). Grounded attackers gain ×1.3 Poison damaging moves (separate from Offense Rule). No auto-poison, residual damage, or immunity bypass; replaces terrain, coexists with weather.',
    },
];


// Dual-slot ability interaction rulings auto-linked when relevant moves or abilities appear.
const ABILITY_INTERACTION_RULES = [
    {
        name: 'Ability Suppression/Protection',
        triggers: ['gastro acid', 'neutralizing gas', 'core enforcer', 'ability shield'],
        line:
            'Rule · Dual-Slot Suppression/Protection: Gastro Acid, Neutralizing Gas, and Core Enforcer suppress both main ability and fixed passive. Ability Shield protects both slots.',
    },
    {
        name: 'Ability Bypass',
        triggers: ['mold breaker', 'teravolt', 'turboblaze', 'sunsteel strike', 'moongeist beam', 'photon geyser'],
        line:
            'Rule · Dual-Slot Bypass: Mold Breaker, Teravolt, Turboblaze, Sunsteel Strike, Moongeist Beam, and Photon Geyser bypass eligible defensive main abilities and fixed passives.',
    },
    {
        name: 'Ability Swap/Copy',
        triggers: [
            'skill swap',
            'role play',
            'trace',
            'entrainment',
            'simple beam',
            'worry seed',
            'mummy',
            'wandering spirit',
            'receiver',
            'power of alchemy',
        ],
        line:
            'Rule · Main-Slot Swap/Copy: Skill Swap, Role Play, Entrainment, Simple Beam, Worry Seed, Mummy, Wandering Spirit, Receiver, and Power of Alchemy affect or copy the main ability only (fixed passive unaffected). Trace mirrors its own slot (main→main, passive→passive; fails if passive-slot Trace targets a Pokémon with no fixed passive).',
    },
];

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

function trimText(s, max) {
    if (!s || s.length <= max) return s || '';
    const cut = s.slice(0, max - 1);
    const space = cut.lastIndexOf(' ');
    return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[.,;:\s]+$/, '') + '\u2026';
}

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
    // Skip standard Gen VII baseline definitions on Pokémon profiles to conserve tokens; baseline interactions still surface on moves.
    if (a.classification === 'official-baseline' || a.classification === 'retired-migration-only') return false;
    const st = String(a.implementation_status || '');
    if (st.includes('deferred') || st === 'retired') return false;
    return !/[<>{}|\x00-\x1f]/.test(a.definition);
}

function standaloneAbilityDef(a) {
    if (!a || a.classification === 'retired-migration-only') return '';
    const st = String(a.implementation_status || '');
    if (st.includes('deferred') || st === 'retired') return '';
    const def = a.definition || (a.classification === 'official-baseline' ? 'Standard Generation VII ability effect.' : '');
    if (!def || /[<>{}|\x00-\x1f]/.test(def)) return '';
    return def;
}

function findMoveMentionPos(moveName, rawText, cleanedPadded, cuedWords) {
    const key = clean(moveName);
    if (!key) return -1;
    const needle = ' ' + key + ' ';
    const pos = cleanedPadded.lastIndexOf(needle);
    if (pos < 0) return -1;
    const singleWord = !key.includes(' ');
    if (singleWord && (AMBIGUOUS_SINGLE_WORD_MOVES.has(key) || key.length <= 4)) {
        if (cuedWords.has(key)) return cuedWords.get(key);
        const escaped = moveName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const callout = new RegExp('(?:["\u201c\u201d\'\u2018\u2019]' + escaped + '["\u201c\u201d\'\u2018\u2019]|\\b' + escaped + '!)', 'i');
        return callout.test(rawText) ? pos : -1;
    }
    return pos;
}

function findAbilityMentionPos(abilityName, rawText, cleanedPadded, cuedAbilityWords) {
    const key = clean(abilityName);
    if (!key) return -1;
    const needle = ' ' + key + ' ';
    const pos = cleanedPadded.lastIndexOf(needle);
    if (pos < 0) return -1;
    const singleWord = !key.includes(' ');
    if (singleWord && (AMBIGUOUS_SINGLE_WORD_ABILITIES.has(key) || key.length <= 4)) {
        if (cuedAbilityWords.has(key)) return cuedAbilityWords.get(key);
        const escaped = abilityName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const callout = new RegExp(
            '(?:["\u201c\u201d\'\u2018\u2019]' + escaped + '["\u201c\u201d\'\u2018\u2019]|\\b' + escaped + '[!?]|\\b' + escaped + '\\s*\\+|\\+\\s*' + escaped + '\\b)',
            'i',
        );
        return callout.test(rawText) ? pos : -1;
    }
    return pos;
}

function collectAbilityCues(cleanedPadded) {
    const cued = new Map();
    for (const re of [ABILITY_BEFORE_CUE_RE, ABILITY_AFTER_CUE_RE]) {
        re.lastIndex = 0;
        let match;
        while ((match = re.exec(cleanedPadded))) {
            cued.set(match[1], match.index);
        }
    }
    return cued;
}

function reduxRestrictionWarning(row, moveName) {
    if (!row?.form || (!row.form.startsWith('Redux ') && row.group !== 'Redux')) return '';
    const entry = resolveRedux(row.form);
    if (!entry?.restrictions) return '';
    const key = clean(moveName);
    if (!key) return '';
    const sentences = entry.restrictions.split(/\.\s+/);
    for (const s of sentences) {
        if (/^(?:No|Remove)\b/i.test(s.trim()) && (' ' + clean(s) + ' ').includes(' ' + key + ' ')) {
            return 'Learnset note (' + row.form + '): ' + moveName + ' is restricted in Redux V1.5.';
        }
    }
    return '';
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
    const result = { text: '', used: [], abilities: [], moves: [], synergies: 0, skipped: [], size: 0, budget };
    if (!idx) return result;
    const candidates = new Set(prefs.pins);
    const recent = [];
    if (prefs.depth) {
        for (let i = chat.length - 1; i >= 0 && recent.length < prefs.depth; i--) {
            const x = chat[i];
            if (!x?.is_system && !x?.extra?.tool_invocations && typeof x?.mes === 'string') recent.push(x);
        }
        for (const m of recent) for (const n of mentions(idx, m.mes)) candidates.add(n);
    }

    const chronological = [...recent].reverse();
    const rawText = chronological.map((x) => x.mes).join(' ').slice(-12000);
    const cleanedPadded = rawText ? ' ' + clean(rawText) + ' ' : '';

    // 1. Pokémon profiles (pins first, up to 4 total).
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

    // 2. Abilities linked to included Pokémon (custom/modified only, deduplicated).
    const seenAb = new Set();
    if (abilityReg && includedRows.length) {
        for (const row of includedRows) {
            for (const abName of rowAbilityNames(row)) {
                const entry = resolveAbility(abilityReg, abName);
                if (!injectableAbility(entry) || seenAb.has(entry.name)) continue;
                seenAb.add(entry.name);
                const abLine = 'Ability \u00b7 ' + entry.name + ': ' + trimText(entry.definition, 260);
                const proposal = (result.text || header) + '\n' + abLine;
                const size = tokens(proposal);
                if (size > budget) {
                    result.skipped.push(entry.name);
                    continue;
                }
                result.text = proposal;
                result.size = size;
                result.abilities.push(entry.name);
            }
        }
    }

    // 3. Standalone ability / passive mentions in recent chat (independent of Pokémon).
    const standaloneMatched = [];
    if (prefs.depth && abilityReg?.abilities?.length && cleanedPadded) {
        const cuedAbilityWords = collectAbilityCues(cleanedPadded);
        const matchedAbilities = [];
        for (const a of abilityReg.abilities) {
            const def = standaloneAbilityDef(a);
            if (!def) continue;
            const pos = findAbilityMentionPos(a.name, rawText, cleanedPadded, cuedAbilityWords);
            if (pos < 0) continue;
            const isOverride = a.classification === 'mega-verse-original' || a.classification === 'official-modified';
            matchedAbilities.push({ a, def, pos, isOverride });
        }
        // Also check migration aliases if an older ability name was mentioned.
        for (const [oldName, newName] of Object.entries(abilityReg.migration_aliases || {})) {
            const pos = findAbilityMentionPos(oldName, rawText, cleanedPadded, cuedAbilityWords);
            if (pos < 0) continue;
            const target = resolveAbility(abilityReg, newName);
            const def = standaloneAbilityDef(target);
            if (!target || !def || matchedAbilities.some((x) => x.a.name === target.name)) continue;
            const isOverride =
                target.classification === 'mega-verse-original' || target.classification === 'official-modified';
            matchedAbilities.push({ a: target, def, pos, isOverride });
        }
        matchedAbilities.sort((x, y) => Number(y.isOverride) - Number(x.isOverride) || y.pos - x.pos);

        let standaloneCount = 0;
        for (const { a, def } of matchedAbilities) {
            standaloneMatched.push(a);
            if (seenAb.has(a.name)) continue;
            if (standaloneCount >= 4) break;
            seenAb.add(a.name);
            const abLine = 'Ability \u00b7 ' + a.name + ': ' + trimText(def, 260);
            const proposal = (result.text || header) + '\n' + abLine;
            const size = tokens(proposal);
            if (size > budget) {
                result.skipped.push(a.name);
                continue;
            }
            result.text = proposal;
            result.size = size;
            result.abilities.push(a.name);
            standaloneCount++;
        }

        // Hypothetical Offense Rule offensive combo preview when 2+ eligible offensive abilities are discussed together.
        const comboEntries = [];
        const comboSeen = new Set();
        for (const a of standaloneMatched) {
            const key = clean(a.name);
            if (comboSeen.has(key) || !RULE6_OFFENSIVE_POOL.has(key)) continue;
            comboSeen.add(key);
            comboEntries.push({ name: a.name, value: RULE6_OFFENSIVE_POOL.get(key) });
        }
        if (comboEntries.length >= 2) {
            const mult = additiveOffense(comboEntries.map((x) => x.value));
            const parts = comboEntries.map((x) => x.name + ' (\u00d7' + x.value + ')').join(' + ');
            const comboLine =
                'Offense Rule combo preview (conditional): ' +
                parts +
                ' = \u00d7' +
                mult.toFixed(2) +
                ' additive (when all conditions apply; STAB, type effectiveness, items, and crits separate).';
            const proposal = (result.text || header) + '\n' + comboLine;
            const size = tokens(proposal);
            if (size <= budget) {
                result.text = proposal;
                result.size = size;
                result.synergies++;
            }
        }
    }

    // 4. Moves mentioned in recent chat (prioritizing campaign overrides and recency).
    if (prefs.depth && (moveReg || cachedMoves.length) && cleanedPadded) {
        const cuedWords = new Map();
        BATTLE_CUE_RE.lastIndex = 0;
        let match;
        while ((match = BATTLE_CUE_RE.exec(cleanedPadded))) {
            cuedWords.set(match[1], match.index);
        }

        const matchedMoves = [];
        for (const m of mergeMoves(moveReg, cachedMoves).values()) {
            if (m.catalogOnly && !m.effect) continue;
            const pos = findMoveMentionPos(m.name, rawText, cleanedPadded, cuedWords);
            if (pos < 0) continue;
            const isOverride = m.classification === 'mega-verse-original' || m.classification === 'official-modified';
            matchedMoves.push({ m, pos, isOverride });
        }
        matchedMoves.sort((a, b) => Number(b.isOverride) - Number(a.isOverride) || b.pos - a.pos);

        for (const { m } of matchedMoves) {
            if (result.moves.length >= 4) break;
            const baseMoveLine = 'Move \u00b7 ' + moveLine(m);
            if (/[<>{}|\x00-\x1f]/.test(baseMoveLine)) continue;

            const extras = [];
            const cond = moveConditions(m);
            if (cond.fixed) extras.push('Fixed: ' + cond.fixed);
            if (cond.variable) extras.push('Variable: ' + cond.variable);
            if (cond.field) extras.push('Field: ' + cond.field);
            if (cond.secondary) extras.push('Secondary: ' + cond.secondary[0] + '% ' + cond.secondary[1] + '.');

            let synAdded = 0;
            for (const row of includedRows) {
                if (abilityReg) {
                    const syn = evaluateContextSynergy(m, row, abilityReg);
                    if (syn.confirmed.length) {
                        extras.push(
                            'Confirmed (' +
                                row.form +
                                '): ' +
                                syn.confirmed.map((s) => s.replace(/\.$/, '')).join('; '),
                        );
                        synAdded++;
                    }
                    if (syn.conditional.length) {
                        extras.push(
                            'Conditional (' +
                                row.form +
                                '): ' +
                                syn.conditional.map((s) => s.replace(/\.$/, '')).join('; '),
                        );
                        synAdded++;
                    }
                }
                const warn = reduxRestrictionWarning(row, m.name);
                if (warn) extras.push(warn);
            }

            const fullLine = extras.length ? baseMoveLine + ' \u00b7 ' + extras.join(' | ') : baseMoveLine;
            const warnOnly = extras.filter((e) => e.startsWith('Learnset note'));
            const warnLine = warnOnly.length ? baseMoveLine + ' \u00b7 ' + warnOnly.join(' | ') : '';
            const candidatesToTry = [
                {
                    text: fullLine,
                    syn: synAdded + (cond.fixed || cond.variable || cond.field || cond.secondary ? 1 : 0),
                },
                ...(warnLine && warnLine !== fullLine ? [{ text: warnLine, syn: 0 }] : []),
                { text: baseMoveLine, syn: 0 },
            ];
            let placed = false;
            for (const attempt of candidatesToTry) {
                if (attempt.text.length > 1100 || /[<>{}|\x00-\x1f]/.test(attempt.text)) continue;
                const proposal = (result.text || header) + '\n' + attempt.text;
                const size = tokens(proposal);
                if (size > budget) continue;
                result.text = proposal;
                result.size = size;
                result.moves.push(m.name);
                result.synergies += attempt.syn;
                placed = true;
                break;
            }
            if (!placed) result.skipped.push(m.name);
        }
    }

    // 5. Custom field conditions & dual-slot ability interaction rules auto-linked from chat or injected context.
    if (prefs.depth && (cleanedPadded || result.text)) {
        const scanText = (cleanedPadded || ' ') + ' ' + clean(result.text) + ' ';
        const injectedMovesLower = new Set(result.moves.map(clean));
        for (const rule of [...CUSTOM_FIELD_RULES, ...ABILITY_INTERACTION_RULES]) {
            if (injectedMovesLower.has(clean(rule.name))) continue;
            if (!rule.triggers.some((t) => scanText.includes(' ' + t + ' '))) continue;
            const proposal = (result.text || header) + '\n' + rule.line;
            const size = tokens(proposal);
            if (size > budget) {
                result.skipped.push(rule.name);
                continue;
            }
            result.text = proposal;
            result.size = size;
            result.synergies++;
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
