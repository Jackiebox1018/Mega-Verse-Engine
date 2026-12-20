# Mega-Verse Engine 0.2.0

A phone-friendly Pokédex extension for SillyTavern. Find a form, see its stats and abilities, and check how it learns moves in Ultra Sun and Ultra Moon. An optional, separately imported UBS/UFM pack adds ordinary-form passive lookups. No AI provider, API key or server plugin is required for lookups.

## Install from GitHub

1. Open **Extensions → Install extension** in SillyTavern. Paste this repository’s root HTTPS URL and confirm. Your host must allow third-party extensions and have access to the repository.
2. Reload ST. If you previously used the 0.1 pilot, disable it to avoid duplicate commands.
3. Tap the wand menu and choose **Mega-Verse Dex**, or enter `/mve`.
4. Try **Vikavolt**. The first lookup needs a connection to PokéAPI. A canon result shows Bug/Electric and a base stat total of 500. Project stat revisions are outside this release.

If you maintain your own copy from a phone, extract the release ZIP in Files. Create an empty GitHub repository, choose **uploading an existing file**, then select all seven extracted files together and commit them at the repository root. Check that manifest.json is visible on the front page. Uploading the ZIP itself or nesting the files inside a folder prevents ST from finding the manifest. The optional Alola pack stays separate. Future releases can replace the files at the same paths. Use the extension update control in ST and reload.

## Import the Alola pack

Save the separate UBS/UFM passive JSON to Files. Open **Storage → Import Alola pack** and select it. ST saves the pack with your account settings on your ST host. This importer accepts the 220-form schema 1 pack. It does not ingest entire lorebooks. Use Storage to remove or replace it. Keep mixed campaign lorebooks active for story information, custom mechanics, cries and additional forms.

## Commands

| Try this | Result |
| --- | --- |
| `/mve` | Search the local name index or browse saved lookups. |
| `/mvcanon Alolan Raichu` | Open the exact canon form and USUM learnset. |
| `/mvcanon Lycanroc` | Choose a matching form. |
| `/mvdata 738 \| /echo` | Display a compact PokéAPI result using STscript. |
| `/mvdex` | Browse the imported project pack. |
| `/mvpassive Toxapex` | See the passive assignment by main ability. |
| `/mvholders Soundproof` | List exact matches in the project pack. |
| `/mvget Glaceon \| /echo` | Display the imported passive in a toast. |

Numeric searches use the PokéAPI Pokémon resource ID. Regional Pokédex numbers can differ. Search accepts names such as Alolan Raichu, Mega Charizard X and Lycanroc Dusk. The two STscript commands return an empty string when no matching record exists. Opening a panel does not insert results into the AI prompt, change a save or simulate a battle.

## Reading the data

- **Gen VII estimate** applies historical stat, type, and ability slot changes supplied by PokéAPI to the current profile. It is available for records with USUM move data and the relevant history arrays. History can be incomplete. **Current** shows the default PokéAPI profile.
- The learnset always uses the exact ultra-sun-ultra-moon version group, including when viewing current stats. No moves from a later game or a related form are added. Level 0 is displayed separately from ordinary level-up moves.
- The passive tab is independent of the canon record. A record does not establish availability, battle legality or campaign unlocks. Custom forms, project stat overlays and automatic AI context are outside 0.2.

## Storage and privacy

Search uses a bundled snapshot of 1,351 names and IDs from [PokéAPI](https://pokeapi.co/api/v2/pokemon?limit=3000). A lookup fetches the selected form from PokéAPI over HTTPS without credentials or a referrer. No chat text, search terms, account settings or custom pack contents are sent to PokéAPI. As with any web request, the destination sees ordinary network metadata.

Compact records are cached in IndexedDB for this browser and ST address, shared across accounts at that address. If browser storage is unavailable, records last only for the session. Use **Refresh** for updated data or **Storage** to clear the cache. ST still needs to be reachable. If a refresh fails, a saved copy remains available.

[PokéAPI documentation](https://pokeapi.co/v2/) · [SillyTavern extension documentation](https://docs.sillytavern.app/for-contributors/writing-extensions/)

Independent fan project. No affiliation with PokéAPI, SillyTavern, Nintendo, Game Freak or The Pokémon Company.
