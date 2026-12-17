# System Search & Galaxy Intelligence preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Version: **0.9.0-preview.2**. Branch: `codex/system-search-intelligence-redesign`, based on approved production v0.8.0 (`0cb9623`). This is an isolated Windows acceptance build. Production versions, update endpoints, original artwork and master are unchanged.

Preview 2 fixes slow System Search tab opening with large visited-system histories. Journal systems, stations and bodies are indexed in one pass, reused across tab mounts, and invalidated when the relevant snapshot records change. Synthetic browser measurements with 1,000 visited systems improved from 1,578–1,760 ms to 70–189 ms. The rebuilt Windows app measured 171 ms from Dashboard, 48 ms from Materials and 56 ms from Ships & Builds with 1,000 journal-recorded systems; full measurements are in the acceptance receipt.

## Using the console

Open **System Search** in the sidebar. The compact workflow selector provides:

- **Systems:** exact name lookup or nearby search, selectable results and a shared intelligence workspace.
- **Stations & Services:** nearby traders, brokers and services. Multiple services mean **ALL at the same station** by default. ANY matching services is available with the bounded-page limitation disclosed.
- **Outfitting:** the existing complete module catalog and exact-identity seller search, with category, size, rating, pad and reference-system filters. Reports are evidence of reported stock, not guarantees.
- **Saved Destinations:** local system/station bookmarks, editable notes, copy, inspection and itinerary actions. Notes save automatically. Bookmarks remain when provider results disappear.

The journal system is the default search reference; manual references are supported. Ordinary System Search, service and outfitting searches use the existing **1–100 LY** provider bound, with 10/25/50/100 LY choices. HGE and Mining retain their existing independent ranges. Advanced Filters contains government, security, population, permit, planetary-port, faction-state and supported system Power presence controls. Power presence describes the system, not the Commander's pledge. Unsupported station-search conditions are disabled with explanations.

Search results sort within the loaded provider page. Twenty rows display at a time; supported provider pagination retrieves up to 50 reports per page, at most 20 pages. Candidate-index counts are not counts of verified matching destinations. EDSM exact lookup is not a full galaxy text index. EDSM-only station fallback covers the named reference system; the console discloses this reduced scope.

Select a result to inspect Overview, Stations & Services, Local Factions and Bodies & Exploration. Station, faction and body details open centered, keyboard-accessible dialogs. Escape closes them; short windows scroll dialog content while keeping actions available. Copy controls copy only the system name.

Station dialogs open Commodities with the selected system, open integrated Outfitting, bookmark the station or add a destination to the local itinerary. **Copy for Galaxy Map** is the supported handoff to the game's map. The local itinerary uses existing coordinate ordering when coordinates are known and supports up to 20 destinations; it does not set an in-game route.

Factions can open HGE Finder with prediction context. Suitable bodies open Mining; ring composition opens **Prospect Locations** and does not assert a confirmed hotspot. Engineering raw materials open Materials. Nearby Support uses known engineers and evidenced services; unavailable coverage is explicit.

## Preserved journeys

The standalone Traders and Components sidebar entries are consolidated into System Search. Their provider services and catalogs remain. Legacy page references redirect to Stations & Services or Outfitting. Materials trader links retain the requested category. Engineering, Dashboard and ship-module links carry relevant destination context.

**Ships & Builds → Find Where To Buy** retains the exact module identifier, current reference, ship pad requirement and draft. **Return to Ships & Builds** restores the builder without discarding pending draft edits. User-selected ordinary outfitting preferences persist.

## Data accuracy and privacy

Journal observations take precedence for matching facts. Community observations retain independent source, observation, retrieval and expiry information. A retrieval time is not a new observation. Generic trader/broker flags do not invent subtypes. An unreported service remains unknown; an explicit negative is displayed as reported unavailable. Station and faction records are associated only with their own system. Known body counts are not presented as a complete system census without survey evidence.

External searches require the existing provider consent and use the native SQLite cache, throttling and response validation. Local/cached-only mode prevents external detail lookups as well as searches. Cached workspaces remain available offline. New requests ignore obsolete responses; queued Spansh requests can be cancelled. Replay blocks external galaxy/provider commands and uses separate workspace/bookmark scope. Search settings, bookmarks, local notes and itinerary are scoped by Commander and live/replay session.

Existing bundled artwork is illustrative. No remote artwork is loaded by this feature. Actual journals are read without modification. Acceptance tests use synthetic journals and reports only.

Provider references inspected during implementation:

- [EDSM API System v1](https://www.edsm.net/en_GB/api-system-v1)
- [Spansh system search fields](https://spansh.co.uk/api/systems/searchable_fields)
- [Spansh station search fields](https://spansh.co.uk/api/stations/searchable_fields)
- [Spansh station service values](https://spansh.co.uk/api/stations/field_values/services/name)
- [Spansh system Power values](https://spansh.co.uk/api/systems/field_values/power)

## Install and rollback

Use the locally delivered **FrameShift Command System Preview_0.9.0-preview.2_x64-setup.exe**, or run the companion preview executable. Close preview 1 before installing preview 2; the preview identity and its saved settings are retained. The application name and identifier (`com.frameshift.command.system-preview`) are separate from production. It uses its own Tauri application data and WebView directories. Production automatic update installation and updater artifact generation are disabled in this preview. The installer is unsigned; it was built locally and is not a public release.

On first launch, select the normal Elite Dangerous journal directory in the preview's Settings. The preview reads those files into its own database. Production database, layouts and WebView data are not migrated or overwritten. Bookmarks created here remain in the preview profile. No installer was automatically run during acceptance; the packaged executable was tested directly.

To roll back, close or uninstall **FrameShift Command System Preview** and reopen the installed production FrameShift Command. Do not remove the production data directory. The separate preview data can be retained for later tests. Nothing has been merged, tagged, published or added to the public updater feed.

## Acceptance evidence and limitations

See `SYSTEM-SEARCH-AUDIT.md` for the original preservation boundaries, `SYSTEM-SEARCH-PRESERVATION.md` for final checks, `system-search-preview-build.json` for artifact hashes, and `system-search-native-verification.json` for actual native/client measurements. Native and browser screenshots are under `screenshots/system-search/` and contain clearly synthetic test records.

Main layout follows the approved compact toolbar, left result list, right cinematic banner, paired information panels, Nearby Support and bottom actions. Station Details follows the approved centered image/identity/facts/services/actions composition. At smaller sizes content wraps or scrolls instead of compressing the entire reference into one viewport. Factual source labels and honest unsupported-data states add some content beyond the illustrative mock-up.

Community coverage and timestamps remain incomplete; stock, services and BGS reports can change in-game. Source-wide live-query performance is not certified by fixture acceptance. Two bounded read-only public Sol probes verified the documented system and combined-service payloads; packaged acceptance uses cached synthetic data for repeatability. No account credentials or user journal data are bundled. No production update or merge is authorized by this preview delivery.
