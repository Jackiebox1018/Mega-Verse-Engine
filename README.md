# Mega-Verse Engine 0.3.0 · Alola

A mobile Pokédex for SillyTavern. The UBS/UFM tab reads a separate Alola database. The PokéAPI tab still searches the original canon index. Lookups do not need an AI provider and never send a message to your chat.

## Upgrade from 0.2

1. If you maintain the GitHub repository, extract the release ZIP in Files. Upload all seven files to the root of the existing repository in one commit. Keep the Alola JSON separate. The repository front page should show manifest.json.
2. In SillyTavern, update Mega-Verse Engine under Manage Extensions, then reload the page. Check for **MVE / 0.3**. If the old title persists, close the tab and open ST again.
3. Open the wand menu → **Mega-Verse Dex** → **Storage**. Choose **Upgrade to 0.3** or **Import Alola pack** and select UBS_UFM_Alola_0.3.json from Files. Allow ST to save the account settings before closing.
4. Try `/mve 036`. Vikavolt should have 600 BST and Stalwart. Tap **Compare USUM** to see the original 500 BST. Scroll to the evolution links and open Charjabug to see the Lv. 45 requirement.

The 0.2 passive pack stays in its original account slot. Removing the full pack restores the old one if present. The PokéAPI cache also carries over. No 0.2 install is required for a new user.

For a new install, use **Extensions → Install extension** in SillyTavern. Paste this repository’s root HTTPS URL, confirm, reload, and follow step 3. Your ST host must support downloadable extensions. Disable any separate 0.1 pilot to avoid duplicate commands.

## Browse the Alola pack

- **All** covers 403 USUM Alola Dex numbers. Three Lycanroc forms, four Oricorio styles and two Wishiwashi states have distinct rows. Six Rotom forms have an EX label. The 415 profiles are a reference and do not determine encounter availability.
- **Changes** shows differences in stats, typing, main or hidden abilities, growth or outgoing evolutions. A passive alone does not add a row to this filter. **Passives** limits the list to assigned forms. **Review** surfaces specific overlaps or interpretation questions.
- Search names, an Alola number, types, abilities or passives. Use **Sort A–Z** to change the order. Tap a result for stats, the passive effect and linked evolutions. On Toxapex, change the main ability to see which passive applies.
- **Compare USUM** uses a bundled Gen VII reference snapshot. Green marks differences. **Open PokéAPI learnset** opens a separate canon record. The live tab and the project snapshot can differ when upstream data changes.
- **Storage → Check lorebook** optionally compares the imported full pack with the original UBS/UFM Base 2.2 World Info JSON. It checks ordinary passive header assignments and the shared Lycanroc rule. It reports missing and conflicting records without changing them. It does not check effect wording or apply arbitrary edits from lorebook prose.

## Commands

| Example | Result |
| --- | --- |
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

Project pack 0.3 uses the UBS/UFM Base 2.2 revision 7 ordinary passive records and selected approved rebalance entries. Each override links to source entries under **Sources**. Unchanged fields inherit the bundled Gen VII reference. The snapshot uses [PokéAPI public tables](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv), including the updated Alola numbering, historic stats, typing and ability slots. Some species with many forms use a single representative form. This is an estimate of USUM mechanics. A slot without a passive assignment gets no invented passive.

Comfey’s inherited hidden ability duplicates its fixed passive. The pack flags both and does not grant a second effect. Lapras’s Hydration is treated as unavailable under the project restriction on benefiting from self-set weather. See **Review** for both cases.

This release focuses on ordinary Alola profiles. It does not resolve Mega, Redux, Totem, Venerated or Partner mechanics, full project learnsets, story gates or battle state. Keep existing World Info active. No automatic prompt insertion is enabled.

## Data handling

The project JSON saves to your account settings on your ST host. The optional lorebook check reads a file locally. The engine does not read chat history. The canon index contains 1,351 names and IDs. Only explicit live canon lookups send a selected form slug to [PokéAPI](https://pokeapi.co/v2/), without credentials or a referrer. A cache hit can avoid the network request. **Refresh** requests updated data. IndexedDB cache records are shared by the browser at your ST address. Clearing site data can remove them. Project profiles remain usable without PokéAPI as long as ST is available.

Independent fan project. No affiliation with PokéAPI, SillyTavern, Nintendo, Game Freak or The Pokémon Company.
