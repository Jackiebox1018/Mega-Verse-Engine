# Mega-Verse Engine 0.5 · Alola

A mobile Pokédex for SillyTavern. The UBS/UFM tab reads a separate Alola database. The PokéAPI tab still searches the original canon index. Lookups do not need an AI provider and never send a message to your chat.

## Upgrade from 0.2 through 0.4.1

1. If you maintain the GitHub repository, extract the release ZIP in Files. Upload all eight files to the root of the existing repository in one commit. Keep the Alola JSON separate. The repository front page should show manifest.json.
2. In SillyTavern, update Mega-Verse Engine under Manage Extensions, then reload the page. Check for **MVE / 0.5**. If the old title persists, close the tab and open ST again.
3. Open the wand menu → **Mega-Verse Dex** → **Storage**. Choose **Upgrade to 0.5** or **Import Alola pack** and select UBS_UFM_Alola_0.5.json from Files. Allow ST to save the account settings before closing.
4. Try `/mve 036`. Vikavolt should have 600 BST and Stalwart. Tap **Compare USUM** to see the original 500 BST. Scroll to the evolution links and open Charjabug to see the Lv. 45 requirement.

Earlier packs stay in separate account slots. Removing 0.5 restores the latest previous pack if present. The PokéAPI cache also carries over. No 0.2 install is required for a new user.

For a new install, use **Extensions → Install extension** in SillyTavern. Paste this repository’s root HTTPS URL, confirm, reload, and follow step 3. Your ST host must support downloadable extensions. Disable any separate 0.1 pilot to avoid duplicate commands.

## Context injection in 0.5

1. Open the intended character or group chat. Select **Context** or enter `/mvcontext`. Opening the panel does not enable injection. Enter a sample like “Mega Zeraora” to see the reference data. Samples stay in the panel.
2. Select **Enable here**. The setting belongs to the current chat and character or group in this account. **On · Disable** turns it off. If a renamed chat has a new identifier, enable it there separately.
3. The default includes the two most recent non-system messages, newest first. Match full names including form qualifiers. Pins take priority and stay until cleared. Use “+” to pin, “×” to remove. Up to three pins and four references total. Choose **Pins only** for manual control.
4. A single system prompt at chat depth one is rebuilt during a supported generation and cleared on generation end, stop or chat change. The extension never adds an RP message. Quiet, impersonation and dry runs are excluded. Look in the generated reply’s prompt inspector to verify delivery. Presets, other extensions or the backend may still truncate or filter prompts.

The preview shows the current window, or a hypothetical sample in its place. The upcoming message, swipe, chat macros and preprocessing can change the actual matches. The cap is measured in UTF-8 bytes, not billed tokens. Default 1,100 bytes, adjustable to 600 or 1,800. Small contexts can lower it further. Under pressure the extension first drops optional detail, then omits whole profiles. No match means zero prompt text.

Only the 0.5 pack can inject. It provides mechanical facts, not locations, acquisition notes or proposed passive names. The current World Info still governs story, access, battle state and exact interactions. Existing World Info matches may overlap. Injection does not scan or rewrite other active lorebooks. There is no automatic tracking of forms, nicknames, HP or transformations. Use specific names such as “Venerated Tapu Bulu” or “Mega Garchomp Z”. Unqualified ambiguous names can be skipped. Alolan Elgyem and Alolan Beheeyem have supplemental Context entries. Ordinary Beheeyem needs “ordinary Beheeyem” or a pin.

## Alola data

- Import UBS_UFM_Base_2_2_MVE_050.json separately in World Info. Use it in place of the prior Base 2.2 book. Keep your prior copy for rollback. Never activate both. Check any character or chat links pointing to the old book.
- **Habitats** lists all 28 ordinary replacements in USUM locations. Try Route 3 or Grovyle. The project uses its own stages and local levels. The five eligible sites follow the Flying Trial split. No QR, weekday or forced encounter. The check verifies the habitat index and the presence of a marked location record, without parsing odds from prose.
- **Review** includes suggested passives. No suggestion counts as active or is exported by commands. The extra profiles use EX, including related evolution stages even when only the evolved Pokémon has a wild slot.
- **Forms → Mega** counts named transformations separately from builds. Player includes trades and test profiles. Full index also exposes archived references. Shared stones use the exact Redux holder and never stack.
- The Alola pack and World Info are private companion files. The merged book is based on Main 2.2.41 and the 0.4.1 distribution changes. Save any edits you made locally before switching. Upload only the eight extension files to the GitHub repository.

## Browse the Alola pack

- **All** covers 403 USUM Alola Dex numbers. Three Lycanroc forms, four Oricorio styles and two Wishiwashi states have distinct rows. Six Rotom forms have an EX label. The 530 profiles are a reference and do not determine encounter availability.
- **Changes** shows differences in stats, typing, main or hidden abilities, growth or outgoing evolutions. A passive alone does not add a row to this filter. **Passives** limits the list to assigned forms. **Review** surfaces specific overlaps or interpretation questions.
- Search names, an Alola number, types, abilities or passives. Use **Sort A–Z** to change the order. Tap a result for stats, the passive effect and linked evolutions. On Toxapex, change the main ability to see which passive applies.
- **Compare USUM** uses a bundled Gen VII reference snapshot. Green marks differences. **Open PokéAPI learnset** opens a separate canon record. The live tab and the project snapshot can differ when upstream data changes.
- **Storage → Check lorebook** optionally compares the imported full pack with the matching UBS/UFM Base 2.2 MVE 041 World Info JSON. It checks ordinary passive header assignments and the shared Lycanroc rule. It reports missing and conflicting records without changing them. It does not check effect wording or apply arbitrary edits from lorebook prose.

## Special forms

Open **Forms** to see the Alola shortlist. The Mega filter counts unique transformation names in 0.5. Other buttons count profiles after search. **Full index** includes wider references in the same project book. Search a species, form, type, ability, stone or source UID. Tap a profile to see its spread and source. **Browse related forms** on an ordinary record searches the full index. This is an OOC tool and includes trial spoilers.

Alola includes ordinary regional matches for Redux and Mega, selected locally documented Mega cases, the trial bosses, specific Partner records and four guardians. A listing does not grant in-game access. A conditional profile may still require an approved encounter, stone mapping or story milestone. Pending and review fields need a ruling. Redux Megas count under Mega and bonded Redux forms under Partner.

## Commands

| Example | Result |
| --- | --- |
| `/mvcontext` | Open chat-specific controls and preview. |
| `/mvhabitat Route 3 \| /echo` | Return an encounter by name, original target, island or area. |
| `/mvforms` | Browse the default Alola special profiles. Add a search term to search the full index. |
| `/mvform Venerated Tapu Koko \| /echo` | Read a single special profile into STscript. Use the displayed name for variants. Missing and ambiguous requests return empty text. |
| `/mve Vikavolt` | Open a project profile when an Alola pack is loaded. Without a pack, open PokéAPI. |
| `/mvdex` | Browse Alola. |
| `/mvalola 036 \| /echo` | Return a concise UBS/UFM profile through STscript. Requires the full pack and one exact match. |
| `/mvpassive Toxapex` | Inspect the conditional passive. |
| `/mvholders Soundproof` | Find exact passive holders, excluding regular and hidden abilities. |
| `/mvget Glaceon \| /echo` | Return a short passive assignment. |
| `/mvcanon Alolan Raichu` | Look up a canon form and available USUM moves. |
| `/mvdata 738 \| /echo` | Return the separate PokéAPI record using its resource ID. |

Numbers on the Alola tab are regional. Numbers on the PokéAPI tab are API resource IDs. Ambiguous family names open a choice of forms. Use an exact form for a single STscript profile.

## Scope and sources

Project pack 0.5 uses the UBS/UFM Base 2.2 revision 41 ordinary passive records and selected approved rebalance entries. Each override links to source entries under **Sources**. Unchanged fields inherit the bundled Gen VII reference. The snapshot uses [PokéAPI public tables](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv), including the updated Alola numbering, historic stats, typing and ability slots. Some species with many forms use a single representative form. This is an estimate of USUM mechanics. A slot without a passive assignment gets no invented passive.

Comfey’s inherited hidden ability duplicates its fixed passive. The pack flags both and does not grant a second effect. Lapras uses hidden Soundproof and passive Drizzle.

The special profiles are a reference. The extension does not enforce battle rules, resolve campaign access, track story progress or supply complete custom learnsets. Keep only the matching Base book active. Automatic prompt insertion defaults to off.

## Data handling

The project JSON saves to your account settings on your ST host. The optional lorebook check reads a file locally. The Context preview and enabled injector read the selected message window locally. Settings and pinned Dex names are saved in ST account storage. Only the generated reference block is added to the normal request to your configured model. Use trusted packs. No chat, sample or query is sent to PokéAPI by the injector. The canon index contains 1,351 names and IDs. Only explicit live canon lookups send a selected form slug to [PokéAPI](https://pokeapi.co/v2/), without credentials or a referrer. A cache hit can avoid the network request. **Refresh** requests updated data. IndexedDB cache records are shared by the browser at your ST address. Clearing site data can remove them. Project profiles remain usable without PokéAPI as long as ST is available.

Independent fan project. No affiliation with PokéAPI, SillyTavern, Nintendo, Game Freak or The Pokémon Company.
