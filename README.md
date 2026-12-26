# Mega-Verse Engine 0.9.4 — Move Registry Reconciliation & Redux Chandelure Update

Reconciles all remaining Move Registry rulings in `MVE_0_7_7_Move_Registry.json` and updates Redux Chandelure's learnset in `learnsets.js` and `Redux_Balance_V1_5_2_Lorebook.json`.

- **Redux Chandelure (`learnsets.js`, `Redux_Balance_V1_5_2_Lorebook.json`):** Removed *Rising Voltage* from level-up and TM/tutor access and added it to explicit restrictions.
- **Move Registry `0.7.7` (`MVE_0_7_7_Move_Registry.json`):**
  - *Rising Voltage*: Removed provisional Redux Chandelure assignment.
  - *Meteor Crash*: Confirmed on evolution for Redux Clefable (and Partner Redux Clefable).
  - *Draco Blade*: Archived (Bethany's Gible mystery gift removed).
  - *Smite*: Approved for most Electric-types as an adaptive-category move (Physical or Special based on higher attacking stat).
  - *Tachyon Slicer*, *Mighty Strike*, *Petal Slash*: Confirmed as Swords of Justice signature moves (Cobalion, Terrakion, Virizion).
  - *Nihil Light*: Confirmed for Mega Zygarde (converted from Core Enforcer upon Mega Evolution).
  - *Meteor Beam* & *Scale Shot*: Approved as official backports with full metadata.
  - *Snipe Shot*: Excluded/deferred from active Alola use.

---

# Mega-Verse Engine 0.9.3 — Complete Redux V1.5 Learnsets

Populates the three previously empty Redux V1.5 learnset lines in `learnsets.js` (and companion `Redux_Balance_V1_5_1_Lorebook.json`):

- **Redux Dewpider / Araquanid (UID 10):** Full level-up, TM/tutor (including approved *Body Press*), and proposed egg moves, preserving no unconditional recovery and Snow/Body Press rules.
- **Redux Ralts / Kirlia / Gardevoir (UID 11):** Shared setup-free Water/Dark NFE base with final-stage Gardevoir *Swords Dance*, *Liquidation*, and *Impale*-eligible piercing coverage (*Poison Jab*, *Smart Strike*, *Fell Stinger*).
- **Redux Ralts / Kirlia / Gallade (UID 12):** Shared setup-free NFE base with final-stage Water/Fairy support/bulky learnset (including approved *Life Dew*), excluding *Swords Dance*, *Spirit Break*, and *Bulk Up*.
- All Redux Mega forms (*Redux Mega Gardevoir*, *Redux Mega Gallade*) automatically inherit their pre-Mega learnsets via `resolveRedux()`.

---

# Mega-Verse Engine 0.9.2 — Active Alola Ability Reconciliation

Reconciles all 16 previously flagged active Alola abilities in `MVE_0_6_2_Ability_Registry.json` and removes the stale Battle Armor slicing-review warning from code.

- **Battle Armor (`dex.js`, `synergy.js`):** Removed the outdated slicing-mitigation review warning and stopped withholding Battle Armor from synergy/context evaluation; Battle Armor uses its approved registry definition (critical immunity + entry hazard immunity).
- **Power Core (`dex.js`):** Formalized the beam/pulse move list (all `pulse`-tagged moves plus canonical beam moves: *Aurora Beam*, *Bubble Beam*, *Charge Beam*, *Hyper Beam*, *Ice Beam*, *Psybeam*, *Signal Beam*, *Solar Beam*, *Moongeist Beam*, *Prismatic Laser*, *Meteor Beam*).
- **Ability Registry `0.6.2` (`MVE_0_6_2_Ability_Registry.json`):** Reconciled all 16 active Alola `clarification-required` entries (*All-Out Melee*, *Flowermaid* [purple petal = Ghost], *Forewarn*, *Freezing Point*, *Healer*, *Honey Gather*, *Illuminate*, *Lift-off*, *Limber*, *Loud Bang*, *Pacifist's Glare*, *Power Core*, *Scrap Taker*, *Venerated Calamity*, *Warmonger*, *Zanshin*). Zero active Alola abilities remain in `Review`.

---

# Mega-Verse Engine 0.9.1 — Complete Ability Synergy & Formatting Pass

Expands `moveInteractions()` (`dex.js`) and `synergy.js` to cover the full Gen VII USUM baseline ability set and all move-interacting Mega-Verse original and official-modified abilities from `MVE_0_6_1_Ability_Registry.json`.

- **Expanded synergy coverage:** Added weather/field offense (*Sand Force*, *Solar Power*, *Dry Skin*, *Catastrophe*, *Heart in the Stars*, *Thunderous Bond*, *Venerated Sloth*), type/STAB/conversion modifiers (*Adaptability*, *Steelworker*, *Water Bubble*, *Pressurized Bubble*, *Flash Fire*, *Fire Mane*, *Dark Aura*, *Fairy Aura*, *Transistor*, *Liquid Voice*, *Pyromaniac*, *Dragonfly*, *Dragonfruit*, *Evaporate*, *Draconian Blood*, *Transmogrify*, *Scrappy*, *Corrosion*), stat/condition/turn-order offense (*Analytic*, *Speed Force*, *Stall*, *Stakeout*, *Guts*, *Flare Boost*, *Toxic Boost*, *Determination*, *Venerated Wrath*, *Hustle*, *Bustle*, *Huge Power*, *Pure Power*, *Neuroforce*, *Fatal Precision*, *All-Out Melee*, *Courageous*, *Super Luck*, *Ambush*, *Predator*, *Infiltrator*, *Mold Breaker*, *Unaware*, *Gale Wings*, *Slipstream*, *Relentless*, *Magical Fists*, *Spirit Bulwark*, *Minion Control*, *Multi-Headed*, *Parental Bond*, *Photo-cleave*, *Hunter's Horn*, *Dead Eye*, *Bad Luck*, *Neurotoxin*, *Overcharge*, *Virus*, *Brain Freeze*, *Dragonslayer*, *Exploit Weakness*, *One for All*), and type/category/contact defensive mitigations (*Thick Fat*, *Filter*, *Solid Rock*, *Prism Armor*, *Overstuffed*, *Heatproof*, *Water Absorb*, *Volt Absorb*, *Lightning Rod*, *Storm Drain*, *Sap Sipper*, *Motor Drive*, *Levitate*, *Eelevate*, *Earth Eater*, *Multiscale*, *Shadow Shield*, *Fur Coat*, *Ice Scales*, *Aura Guard*, *Guardian Coat*, *Inflatable*, *Heavy Metal*, *Light Metal*, *Limber*, *Water Compaction*, *Crust Coat*, *Mountaineer*, *Liquid Armor*, *Molten Armor*, *Poison Absorb*, *Soothing Presence*, *Juggernaut*, *Petroleum Jelly*, *Rainbow Scales*, *Phantom*, *Exposed Core*, *Freezing Point*, *Reprisal Barbs*, *Permafrost*, *Drowsing*, *Raw Wood*, *Loose Rocks*).
- **Offense Rule direct offensive pool updated:** Includes *Amplifier*, *Big Pecks* (MVE contact), *Power Core*, *Cloudburst*, *Earthbound*, *Frozen Soul*, *Psychic Mind*, *Steelworker*, *Transistor*, *Water Bubble*, *Pressurized Bubble*, and *All-Out Melee*.
- **Context formatting fixes:** Removed duplicate `Status · Status` label on status moves in `moveLine()` and stripped trailing periods before `; ` separators in `context.js`.

---

# Mega-Verse Engine 0.9.0 — Intelligent Context Injection

Upgrades the MVE 0.5 context injection pipeline with universal move classifications, conditional mechanics, ability interactions, Pokémon-specific synergy, and Redux learnset restriction awareness — while graduating previously labeled preview tools into completed release features.

## What’s new in 0.9.0

- **Intelligent Context Injection (`context.js`):**
  - **Battle-cue filtering:** Common single-word moves that overlap with everyday prose (e.g., *Protect*, *Rest*, *Cut*, *Bite*, *Fly*, *Psychic*, *Wish*) now require a battle cue (such as *"used Protect"*, *"Protect!"*, or quoted callouts) before injecting, preventing false-positive token spend.
  - **Token-efficient ability linking:** Only Mega-Verse original and official-modified abilities inject standalone definitions (with clean word-boundary trimming above 260 characters instead of silent drops). Gen VII baseline abilities no longer consume standalone tokens, yet remain active for move-synergy evaluation.
  - **Override & recency priority:** Matched moves prioritize campaign overrides/originals and most-recent mentions; cached USUM moves work even without an imported Move Registry, and incomplete `catalogOnly` stubs are never injected.
  - **Confirmed vs. conditional separation:** Integrates `conditional.js`, `dex.js`, and `synergy.js` into injected move lines without assuming active main abilities, HP thresholds, or battle outcomes. Fixed passives and single-main Pokémon emit confirmed interactions and Offense Rule additive offensive multipliers; multi-main, `byMain`, target-dependent, and field-dependent interactions are explicitly marked conditional.
  - **Redux V1.5 learnset restriction notes:** Surfaces a brief informational note if a mentioned move is explicitly prohibited for an included Redux form.
- **Graduated features (Preview labels removed):**
  - **Conditional mechanics (`conditional.js`):** Expanded Gen VII secondary-effect, variable-power, fixed-damage, and field-condition coverage; updated Blizzard, Aurora Veil, and Hail to reflect the approved Unified Hail/Snow rule; added approved custom/backport conditional moves (*Aero-Shot*, *Bravado*, *Rising Voltage*, *Grassy Glide*, *Hearth Bloom*, *Meteor Crash*, *Petal Slash*, *Blue Moon*, *Smite*, *Floaty Fall*, *Splishy Splash*, *Buzzy Buzz*, *Sizzly Slide*).
  - **Move interactions & Pokémon synergy (`dex.js`, `synergy.js`):** Integrated approved Mega-Verse / Redux V1.5 abilities (*Rocky Exterior*, *Moon Spirit*, *Fighting Spirit*, *Ghostlight*, *Molten Down*, *Scrap Taker*, *Catastrophe*, *Spirit Bulwark*, *Tactical Retreat*, *Abyssal Hunter*, *Merciless*, *Pressure Membrane*, *Crispy Cream*) with Offense Rule additive stacking and *Aero-Shot* Technician handling.
  - **Classification fix (`classification.js`):** Fixed ID #724 name typo (*Searing Sunraze Smash*).

## Remaining data-blocked items (reference-only)

- **Battle Armor:** Slicing mitigation discrepancy between audit notes and the installed Ability Registry remains flagged for reconciliation; Battle Armor is withheld from automated context rules.
- **Redux V1.5 empty learnsets:** *Redux Dewpider/Araquanid* and *Redux Ralts/Kirlia/Gardevoir/Gallade* have no source-listed learnset tables yet and remain unresolved without canonical fallback.
- **PokéAPI move text:** On-demand PokéAPI move descriptions reflect modern text rather than strict Gen VII USUM wording.

## Upgrade instructions

1. Back up your active extension folder and exported databases.
2. Extract `MVE_0_9_0.zip` into your existing Mega-Verse Engine extension folder, replacing all extension files.
3. Restart SillyTavern and reload the browser. Verify the header reads `ROTOM-DEX · MVE 0.9.0`.
4. Existing imported Alola, Ability, and Move registries and cached PokéAPI records are preserved automatically.

---

# Mega-Verse Engine 0.8.6 — Complete movepool analysis preview

Adds registry-backed ball/bomb, wind, powder, dance, recoil/crash, healing, low-power, priority, reflection and contact interaction previews. Sheer Force uses only explicit approved move rulings for now; canonical secondary-effect extraction is pending. No registry changes. Battle Armor and historical validation remain pending. Interactions are advisory, not battle execution. Replace all extension files and restart.

# Mega-Verse Engine 0.8.2.1 — Move Dex UI refinement

Compact stats, move family chips, grouped interactions and expandable raw metadata. No registry or interaction rule changes. Historical review and Battle Armor reconciliation remain pending.


Bundled offline index of IDs 1–742 and 822 classification records. Modern Showdown metadata is advisory; no modern stats/effects imported. PokéAPI details remain on demand. Existing imported registries remain authoritative for move mechanics. Historical validation, Battle Armor reconciliation, and live testing pending. No learnset changes. Replace extension files including new classification.js; restart.

# Mega-Verse Engine 0.8.1 — Classification integration

A SillyTavern extension for Pokémon Ultra Blazing Sun / Ultra Full Moon (UBS/UFM). The Rotom-Dex interface combines regional profiles, special forms, ability and passive definitions, reviewed moves, PokéAPI references and optional battle-context injection.

## Install or upgrade

1. Back up the active extension folder and exported databases.
2. Replace the seven extension files (index.js, dex.js, storage.js, context.js, style.css, catalog.json, manifest.json) in the existing extension folder. Do not create a second active copy.
3. Restart SillyTavern and reload the browser. Verify the header reads MVE 0.8.1.
4. Existing working imports may be retained. For a fresh installation, import the three included JSON packs through Storage: Alola RC1, Ability Registry 0.6.1 and Move Registry 0.7.6. Do not import the Redux prose lorebook as a database.
5. Open UBS/UFM → Moves → Load complete canonical name index. Internet access to PokéAPI is required. The name index is session-only; individual details use the existing IndexedDB cache.

## Features and authority

- UBS/UFM: regional Pokémon, habitats, approved patches and passives.
- Forms: Redux, Mega, Totem, Partner and other special profiles. The supplied Alola pack preserves the approved Gallade redistribution.
- Moves: All, Original, Modified, Tagged and Canon filters. The reviewed registry takes precedence over canonical details; pending/deferred mechanics are excluded. Original includes cross-campaign reference entries, not automatic learnset permissions. Modified includes approved official backports/adaptations.
- Canonical name index: IDs 1–742, a Generation VII candidate range, not a verified USUM availability list. Tap an indexed move to retrieve its details. Type/effect searches require detailed records. Canon lists baseline entries, not overridden ones.
- Ability registry: definitions for main abilities and fixed passives. Offense Rule adds eligible independent offensive bonuses once (1.5× and 1.3× become 1.8×).
- Context: optional budgeted injection of recognized profiles, abilities and moves. Name-only catalog rows are not injected. Review the preview before relying on it in play.
- Storage: imported datasets and cached references are separate. Clearing the cache is not an upgrade requirement.

## Known limitations

PokéAPI details are not yet comprehensively reconstructed to historical USUM mechanics. The index is fetched online and does not provide full offline move details. Full classification coverage, approved Redux learnset integration and live context validation remain future milestones. This is a reference/context extension, not a battle simulator. No new balance decisions are introduced in this preview.

## Troubleshooting

If the header still reads 0.6 or 0.7.6.1, verify the active extension folder and restart before reimporting. If the canonical index fails, check access to pokeapi.co and retry. Preserve working Pokémon and ability imports. If a move is missing, check the selected filter and registry version.

## Roadmap

0.8.0: canonical name discovery (preview). 0.8.1: classification integration. 0.8.2: approved learnsets. 0.8.3: context injection improvements and live validation.

## 0.8.0.1 hotfix
Preserves exact PokéAPI slugs, including double hyphens in generic Z-Move variants. Physical and special variants remain separate. Existing databases are unchanged.

## 0.8.1 classification integration

Move cards show potential attacker/defender ability interactions and active registry definitions. Approved registry tags and horn/piercing/drilling/slicing rules are combined with a curated positive canonical tag list; it is not exhaustive. Missing tags do not establish ineligibility. Generic Z-Moves and known signature Z-Moves do not inherit ordinary classification benefits. OHKO moves retain tags but only the normal No Guard interaction is suggested. Fixed multihit moves do not receive Skill Link suggestions. Context adds conditional hints only for abilities already injected, within the existing budget. This is reference guidance, not a battle simulator. Offense Rule adds independent eligible offensive bonuses once. Battle Armor has a discrepancy between audit notes and the bundled registry; no mechanical change is applied. Historical metadata and full learnsets remain pending.

## 0.8.3.1 — Conditional mechanics preview
Adds a conservative manually curated Gen VII subset: 29 secondary-effect records, variable/fixed damage and weather/screen notes; No Guard and Compound Eyes previews. Does not infer secondary effects for unreviewed moves or overwrite custom overrides. Battle Armor conflict and full historical audit remain open. No battle execution. Existing registry files unchanged. Live testing pending.

## 0.8.4
- USUM baseline lookup in campaign profiles; exact form only.
- Redux V1.5 structured source-listed level-up, TM/tutor and egg data where present; proposed eggs separated. No canonical fallback for Redux.
- Missing source sections remain unresolved. No comprehensive campaign legality, evolution inheritance, or signature audit yet.
- Existing registries and cache retained.

## 0.8.4.1

Fixed the campaign profile return callback scope so the USUM baseline learnset loader and source controls render. Redux learnsets and registries are unchanged. Live SillyTavern verification pending.

## 0.8.5 — Pokémon-specific synergy preview
- Select a main ability and a source-listed move inside the loaded campaign or Redux learnset. Fixed passive is read from the profile, including main-dependent mappings.
- Displays matching attacker/either interactions and selected conditional effects; independent supported damage bonuses add under Offense Rule.
- No battle simulation, defender selection, automatic context injection, or new balance decisions. Canonical acquisition is reference-only; Redux inherited permissions remain subject to audit. Special non-Redux forms without audited learnsets remain unsupported.
- Move details may require PokéAPI; registry imports remain necessary. Interaction coverage and historical move metadata are incomplete. Conditional bonuses, conversion and critical hits are not included in the numeric preview.

## 0.8.6 — Complete movepool analysis

Bulk evaluation of unique source-listed moves, with overlapping ability, stat, utility and native STAB groups. Base offensive stats differing by at least 20% are labeled stronger/weaker; this is a heuristic, not a viability ranking. Special damage mechanics are flagged for review. Cached data is preferred; three concurrent lookups, stop control, and explicit unavailable-move reporting are provided. Existing source restrictions and conditional resolver limitations remain. No balance changes. Live SillyTavern validation pending.
