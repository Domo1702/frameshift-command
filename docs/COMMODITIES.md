# Commodity Market Search — private Trading Preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Implemented on codex/commodities-market-integration from verified 0.5.0 master (45e3e6d). The production version, installer/update feed and master are not changed by this feature.

## Included

- Buy, Sell, Trade Routes and My Cargo use one typed market search/calculation service.
- The approved structure is retained: cinematic header and four tabs, unified search filters, a dominant paginated table, and three lower columns for docked commodities, mining buyers, and route planner with the compact assistant beneath it.
- Searches offer 25/50/100/250/500 LY, reference-system override/live reset, pad/planet restrictions, maximum observation age, quantity and minimum demand. Price ranking prioritizes adequate supply/demand before price.
- Spansh is verified through actual native requests. EDData uses its documented import/export contract and separate consent; only consented providers are eligible for automatic fallback. SQLite caches preserve observation timestamps separately from retrieval timestamps. Requests are bounded and throttled; offline mode uses only matching local journal records.
- The 270-item commodity catalog uses attributed FDevIDs identifiers. Existing bundled station/space backgrounds, ore imagery and category pictograms are reused; normal appearance has no remote image dependency.
- Market.json records are shown only for the current matching station/market/system. Undocking clears the current docked panel. Cargo.json and journal updates follow the existing Commander store; companion files predating the active session cannot leak across rapid profile changes.
- Cargo cost basis is shown only when a complete, quantity-matching purchase history establishes it. Mining/unknown acquisition costs remain unknown. Mission and stolen cargo are not offered as unrestricted ordinary market sales.
- Route tonnes respect available cargo space, buying budget, supply, demand and current hull landing size. Estimates distinguish revenue, purchase cost and gross margin; operating costs and bulk-sale effects are unknown. Distances are straight-line. Jump lower bounds require a known fitted unboosted range and do not claim a plotted viable route.
- Saved routes and alerts persist by Commander/replay scope in local preferences. Alerts support price/volume conditions and configurable 5/15/30/60-minute intervals while the app is open. Checks are serialized; new-report notices respect the app's arrival-alert setting. They do not promise live in-game prices.
- The compact question field searches the same market service, provides factual related results, opens market details, copies systems and links to commodity/route views. Optional configured OpenAI can explain validated cached reports via a read-only tool. Ordinary searches do not require AI.
- Dashboard Commodities service opens the new page. Mining includes a handoff using the selected resource and current system. Existing specialist pages remain accessible.
- Navigation follows the reference groups. System Search aliases existing Live Galaxy; Engineering aliases Engineers. Galaxy Map is explicitly scoped as a recorded-system directory, Data exposes diagnostics/settings, and Fleet Carrier is a journal-observation starting page, with no fabricated management controls.

## Verification and screenshots

See commodities-native-verification.json for actual Windows provider/cache, docking, cargo, route, assistant, alert restart, profile/replay and nine-size checks. Native captures account for the title bar; 1200 × 960 yields client 1184 × 921, and 1080 × 960 yields 1064 × 921.

- [Populated reference size](screenshots/commodities/native/populated-reference-1448x1086.png)
- [Reference-size initial Buy](screenshots/commodities/native/buy-1448x1086.png)
- [Primary 1200 × 960](screenshots/commodities/native/buy-1200x960.png)
- [1080 × 960](screenshots/commodities/native/buy-1080x960.png)
- [Landscape](screenshots/commodities/native/buy-1920x1080.png)
- [Sell](screenshots/commodities/native/sell.png)
- [Trade Routes](screenshots/commodities/native/routes.png)
- [My Cargo](screenshots/commodities/native/cargo.png)
- [Assistant](screenshots/commodities/native/assistant.png)
- [Populated three lower panels](screenshots/commodities/native/lower-panels.png)
- [Market Alerts](screenshots/commodities/native/alerts.png)
- [Reference comparison](screenshots/commodities/comparison/side-by-side.jpg)
- [50% diagnostic overlay](screenshots/commodities/comparison/overlay-50-percent.png)

The comparison report explicitly does not claim pixel equivalence. Actual native screenshot pixels are retained; resizing is applied only to the labelled diagnostic comparison. Differences include source-driven text, native chrome, existing artwork, factual labels and source/pagination controls. At small sizes, vertical scrolling and an internal horizontally scrollable table retain readable controls; the body has no unintended horizontal overflow.

Automated validation: TypeScript/optimized preview build, 328 frontend tests, 51 Rust tests and 48 browser tests passed, followed by focused acceptance checks for later assistant links/category icons. Native evidence and build hashes are recorded in [native verification](commodities-native-verification.json) and the [build receipt](commodities-preview-build.json). A parallel artwork test initially timed out; its sequential rerun and the full sequential suite passed.

## Preview 0.6.0-preview.2 update

The sidebar now uses the same artwork, widths, group headings and row styling across all pages. Galaxy Intelligence contains System Search, HGE Finder, Missions, Traders, Materials and Commodities. Operations contains Engineering, Ships & Builds, Mining, Components and Fleet Carrier. Utilities contains AI Search, Market Alerts, Galaxy Map and Settings. Dashboard remains first. Data and the full read-only diagnostics/backup controls are inside Settings.

The update passed TypeScript/optimized Windows packaging, 10 relevant browser checks, and packaged Windows checks at 1448 × 1086, 1080 × 960 and the 560 × 600 minimum. The native checks confirm exact ordering, Data diagnostics, no body overflow, isolated database, unchanged source journals and rail persistence after restarting. See [native preview verification](navigation-preview2-native-verification.json) and [native screenshots](screenshots/navigation/native-preview2). The full 328/51/48 regressions above describe the preceding preview; they were not all rerun for this navigation change.

Private download: [0.6.0-preview.2](https://github.com/Domo1702/frameshift-command/releases/tag/v0.6.0-preview.2). GitHub repository access is required.

## Private test build and rollback

Installer: .tools/trading-preview/FrameShift Command Trading Preview_0.6.0-preview.2_x64-setup.exe.

The preview uses com.frameshift.command.trading-preview and its own SQLite/WebView directories. Production update installation is disabled. No signing key or credential is needed for the preview build; Windows Authenticode signing is not configured. Build with scripts/build-trading-preview.ps1. Run scripts/commodities-smoke.mjs against isolated synthetic fixtures.

Install the preview alongside production, connect your journal folder read-only and enable only the desired external providers. Close the preview and reopen FrameShift Command 0.5.0 to return to production. Uninstalling the preview does not require removing production data. No public release, production-feed change or master merge is included.

## Known limitations

Community reports are incomplete and can be stale. Search results cover bounded provider pages, not an exhaustive best-price census. Large-pad searches exclude unknown pad compatibility; when planetary ports are excluded, unknown planetary status is excluded too. Unknown observation ages are excluded by the freshness filter instead of being treated as fresh.

EDData's public endpoint returned HTTP 522 during inspection. Its documented schema/price viewpoint is tested, but live fallback availability was not verified. No Inara scraping or direct unmanaged EDDN subscription is used. Carrier markets are conservatively excluded from search rather than claiming access permissions; the Fleet Carrier page displays only recorded evidence.

The optional paid OpenAI request was not executed in QA; the deterministic question flow and read-only factual market tool were tested. Native test Commander/journal records are synthetic; external market rows are real sourced reports. Historical cost basis is incomplete for mined, transferred, mission or previously unrecorded cargo. The station panel requires a matching Market.json record; unseen station-specific Shipyard/Outfitting/Mission Board content remains unknown and its tabs open the corresponding recorded in-app pages.

Artwork is illustrative. Layout preserves the design hierarchy and panel arrangement, with source/settings additions and scrolling where needed. It is not asserted to be 100% pixel equivalent.
