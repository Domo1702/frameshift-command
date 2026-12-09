# Mining Operations — compact console acceptance preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Historical preview acceptance record. The user subsequently approved production publication and the master update; see [v0.8.0 release report](RELEASE-0.8.0.md).

Baseline: verified private production master 6430522ea7f0d212649be6d7b4936d4dceae1216, stable v0.6.1. GitHub latest release and remote master were checked before implementation. Work is local on codex/mining-compact-console. No merge, remote publication, public release or production-feed update has been performed.

## Implemented

- Exactly two primary modes: Asteroid Mining and Rhino Surface Mining. Each has Reported Sites and Prospect Locations; one form and one results table render at a time.
- Compact cinematic header, existing artwork/icons, orange active tabs, cyan details, consistent row/table styling, an internally scrolling result viewport and a slim Sell footer. The shared top bar and production sidebar are unchanged.
- Current journal reference with intentional manual override, the existing shared/persisted 100/250/500/1,000/5,000 LY radius, meaningful reserve/ring/source/age/count/reference-only/Favorites filters, sorting, refresh and bounded provider paging. No meaningless overlap or large-pad mining controls were copied from the illustration.
- Local journal hotspot and planetary-site observations update from the existing state projection. Shared ring-candidate transformations (`miningBodyRows` in `src/lib/mining.ts`) and the existing Spansh query/cache/limits are reused. No new market backend is introduced.
- Journal confirmed, community reported, stale, simulated and prospective evidence are distinct. Observation timestamps are independent of retrieval timestamps. Pristine reserves require matching ring/body scan evidence. Counts never claim overlaps, coordinates or yield.
- Centered HTML dialog, darkened backdrop, responsive/scrollable contents, X/Escape close, native keyboard focus containment and focus restoration. System names and the Copy System action copy only the system. Body/ring names have no redundant copy control.
- Scoped mode/filter/Favorites preferences per Commander and live/replay scope. Search results are guarded against abandoned requests, reference/mode/resource changes and consent changes. Live journal following and manual references remain distinct.
- Mining-to-Commodities Sell preserves the selected resource, uses the current journal system, and reads recorded ship cargo through the existing handoff. Resources not carried start with an editable search quantity of zero, without implying inventory. Zero search quantities now persist correctly in the shared market workspace.
- Raw engineering searches and the duplicate selling-market table are removed from the Mining UI. Engineering Materials opens the existing Materials page. Shared raw-data ingestion, APIs, Materials inventory/farming locator, trade planner and Surface Tracker are retained.

## Verified

| Boundary | Evidence |
| --- | --- |
| UI, labels, layout | 54-test full browser regression passed; six final focused mining checks passed after centering and profile/consent refinements. Includes eight browser client sizes, popup focus/centering, filters, pagination, errors, stale responses, replay and Commander separation. |
| Client/data contracts | 335 frontend tests across 45 files passed, including new evidence normalization tests and existing mining/market calculations. TypeScript and optimized preview build passed. |
| Rust/backend preservation | All 51 Rust regressions passed. Only the isolated Mining Preview identity was added to the existing preview allowlist/default sizing; provider and journal-ingestion behavior are preserved. |
| Packaged Windows | Synthetic journal fixtures, eight mapped hotspots, asteroid prospects, Rhino reports, unavailable-data state, exact modal centering, system-only clipboard content with clipboard formats restored, Favorites/radius after restart, Materials and Commodities handoffs passed. |
| Live provider | Native backend probe to existing Spansh rings query returned a community report with 50 loaded bodies. This was a backend probe; community UI states were exercised with explicitly synthetic browser reports, not presented as native live UI evidence. |
| Assets and isolation | All 257 original public assets and 186 reference images remain byte-for-byte unchanged. Synthetic journal and Market.json bytes remain unchanged. Preview SQLite/WebView data are isolated and production update installation is disabled. |

The first fixture run shared one evidence object between observations; that test fixture was corrected. Visual inspection caught the initial popup alignment issue; the final layout uses explicit modal centering and tests account for the native scrollbar gutter. Early native harness runs also exposed a misspelled WebDriver element identifier; the corrected final run passes. Failed diagnostic captures are preserved in ignored local tooling, not delivered as acceptance screenshots.

## Native screenshots

Actual outer window sizes account for native borders/title bar: 1200×960 → 1184×921 client; 1080×960 → 1064×921; 1366×768 → 1350×729; 1600×900 → 1584×861; 1920×1080 → 1904×1041.

- [Asteroid / Reported — 1200×960](screenshots/mining-compact/native/asteroid-reported-1200x960.png)
- [Asteroid / Reported — 1080×960](screenshots/mining-compact/native/asteroid-reported-1080x960.png)
- [Asteroid / Reported — 1366×768](screenshots/mining-compact/native/asteroid-reported-1366x768.png)
- [Asteroid / Reported — 1600×900](screenshots/mining-compact/native/asteroid-reported-1600x900.png)
- [Asteroid / Reported — 1920×1080](screenshots/mining-compact/native/asteroid-reported-1920x1080.png)
- [Asteroid / Prospects](screenshots/mining-compact/native/asteroid-prospects.png)
- [Rhino / Reported](screenshots/mining-compact/native/rhino-reported.png)
- [Rhino / Prospects — unavailable](screenshots/mining-compact/native/rhino-prospects-unavailable.png)
- [Centered location details](screenshots/mining-compact/native/location-details.png)
- [Commodities Sell handoff](screenshots/mining-compact/native/commodities-sell-handoff.png)

[Native verification](mining-compact-native-verification.json) · [Build receipt and SHA-256](mining-compact-preview-build.json).

## Preview installation and rollback

Current local installer: .tools/mining-preview/FrameShift Command Mining Preview_0.7.0-preview.2_x64-setup.exe. This adds the [current ship readings fix](SHIP-READINGS-FIX.md), with its own validation and installer hash; the original preview.1 build receipt above is retained as historical evidence. Dedicated identity: com.frameshift.command.mining-preview. Source remains on the local private feature branch. The preview is not published or signed with production update credentials; Windows Authenticode signing is not configured.

Install alongside production, connect journals read-only through Settings, and enable only the desired providers. Close/uninstall Mining Preview to return to production 0.6.1; production data needs no restoration. Rebuild with scripts/build-mining-preview.ps1. Native checks use scripts/mining-console-smoke.mjs and synthetic journals, not real Commander files.

## Known limitations and remaining integration

- Rhino Prospect Locations intentionally shows NO VERIFIED PROSPECT CANDIDATES AVAILABLE. The existing backend has mapped site counts but no independent, justified planetary prospect index. Adding such a licensed/verifiable source is a remaining integration task.
- Rhino site commodities and deposit coordinates remain unknown. No ore filter, fabricated coordinates or Track action is shown. An eligible fixed mining-site source with validated surface coordinates would be needed before handing a Mining location to the existing Surface Tracker. Existing Materials fixed targets and tracker continue to work.
- Missing local body classification/arrival metadata remains Unknown; external reports display those fields when supplied. Unknown historical distances cannot be included within a bounded radius without recorded system coordinates.
- Sorting/filtering operate on loaded local observations and one bounded external page; the UI does not claim a global best-site census. A provider page contains up to 50 bodies and traversal retains the existing 20-page bound.
- Community coverage can be incomplete or stale. Ring composition identifies a prospect and never proves a hotspot or yield. No overlap, quality score or deposit coordinates are invented.
- Results scroll internally; smaller windows can also use vertical page scrolling and the table's accessible internal horizontal scroll. No supported browser/native viewport showed unintended horizontal page overflow.
- Installer lifecycle, physical-monitor scaling outside the tested native environment and live gameplay acceptance remain user checks. The packaged executable was tested directly; the installer was built but not executed.

## Change map

- src/lib/mining-console.ts and its tests: row normalization, evidence/filter/sort rules, scoped state.
- src/components/MiningOperations.tsx and mining-operations.css: compact page, tabs, toolbar, results, dialog and Sell footer.
- src/components/Galaxy.tsx: existing Mining route delegates to the new console; other galaxy/HGE/trader pages remain intact.
- src/components/Commodities.tsx: cargo-aware handoff clears stale quantities and supports/persists zero search quantities.
- tests/mining-fixture.mjs and updated mining/range/navigation UI tests: synthetic coverage and intentional removal of duplicated UI.
- src-tauri/tauri.mining-preview.conf.json, desktop.rs, scripts/build-mining-preview.ps1 and mining-console-smoke.mjs: isolated local preview and reproducible native acceptance.

User acceptance is required before any merge, release or publication.
