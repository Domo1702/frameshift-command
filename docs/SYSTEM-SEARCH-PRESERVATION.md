# System Search acceptance and preservation report

Feature branch: `codex/system-search-intelligence-redesign`. Production baseline: v0.8.0, master `0cb96237578c8a234153c3a329079065eea869ec`. Audit commit: `350bddd`.

After the PC outage, the feature branch's loose ref contained zero bytes instead of its saved hash. The ref, index and intact reflog were backed up under `.tools/outage-recovery-20261017/`. Only that branch pointer was restored to verified performance-fix commit `02b16e51a3ea7f1087570aa241a2eb0cadcdf092`; `git fsck --full --no-dangling` passed afterward. Working source, pending documentation, production master and existing data were retained.

The first post-outage packaged launch detected `asset not found: index.html`. The generated compressed HTML cache file was verified to contain only zero bytes and failed Brotli decompression; Tauri's code generator reuses existing cache files. The generated cache was archived under the same recovery directory and regenerated from source. No original bundled artwork or source asset was removed.

## Validation

| Check | Result |
| --- | --- |
| TypeScript | `npm run check` passed. |
| Frontend | Preview 2: 47 files, 355 tests passed with `npm test -- --maxWorkers=2`, including large history indexing and source/profile invalidation. |
| Tab-switch performance | Same browser fixture with 1,000 visited systems: 1,578/1,760/1,721 ms before, 189/70/104 ms after. Packaged Windows preview 2 with 1,000 actual synthetic journal events: Dashboard 171 ms, Materials 48 ms, Ships & Builds 56 ms. |
| Rust | 56 tests passed with locked dependencies. Includes existing journal/database/provider tests and new system/service filter assertions. |
| Browser regression | Preview 1: 70 of 71 passed in the full run; the remaining new Mining handoff test used an incorrect accessibility selector and passed after correction. Preview 2: all eight focused System Search checks passed, including a new 1,000-system tab-switch/live-update regression. Unrelated feature checks were not repeated for this scoped performance fix. |
| Packaged Windows | Real preview executable passed the complete native harness: real Tauri commands, SQLite cache, synthetic journal import/update, clipboard, focus return, bookmarks/notes after restart, exact seller lookup, builder draft return and replay command rejection. |
| Native isolation | Preview identifier/version/updater state asserted; test database under isolated test root; production sentinel untouched; journal fixture original prefix unchanged except the test's explicit new event append. |
| Visual acceptance | 30 native screenshots across ten workflow views at 1200×960, 1080×960 and 1920×1080. Six browser main/modal screenshots. |
| Additional sizes | Native and browser checks at 1600×900, 1366×768, 900×900, 760×1000 and minimum 560×600, accounting for native title bar/client dimensions. No page horizontal overflow; dialogs centered with visible footer actions. |
| Live schema probes | Two bounded read-only Sol searches verified system filters and combined station services against Spansh. Native acceptance itself uses cached synthetic reports. |
| Production state | Final read-only remote check: private/public stable release v0.8.0, remote master still `0cb9623`. No merge, tag, release, feed write or source push. |

An initial native test harness used programmatic clicks, which do not focus their target, and malformed JavaScript selectors. The completed harness uses trusted WebDriver clicks with centered targets and valid selectors. The final native run passed without weakening the focus/clipboard assertions. Edge WebDriver reports a version compatibility warning with the installed WebView; it completed acceptance successfully.

## Reference comparison

The approved clean reference governs heading/filter placement, left selectable results, right cinematic system banner, paired Overview/Stations and Factions/Bodies, compact support and bottom actions. The approved modal governs the centered orange frame, dark overlay, station image, identity, two-column facts, service grid and two-column footer. Actual native main, selected-system, station and builder-handoff images were visually inspected against these compositions, including both primary widths and landscape. Additional source indicators, unknown values, illustrative-art labels and honest route/copy semantics replace unsupported mock-up claims. Compact windows scroll vertically to retain readable facts and controls.

Native examples:

- `screenshots/system-search/native/main-page-1200x960.png`
- `screenshots/system-search/native/selected-system-1200x960.png`
- `screenshots/system-search/native/selected-system-1920x1080.png`
- `screenshots/system-search/native/station-details-1200x960.png`
- `screenshots/system-search/native/station-details-1080x960.png`
- `screenshots/system-search/native/stations-services-1200x960.png`
- `screenshots/system-search/native/outfitting-1200x960.png`
- `screenshots/system-search/native/saved-destinations-1200x960.png`
- `screenshots/system-search/native/faction-details-1200x960.png`
- `screenshots/system-search/native/body-details-1200x960.png`
- `screenshots/system-search/native/builder-outfitting-handoff-1200x960.png`
- `screenshots/system-search/native/saved-after-restart-1200x960.png`

## Existing features retained

| Area | Preservation evidence |
| --- | --- |
| Dashboard and notifications | Existing console ordering, current facts, artwork switching, copy, replay, saved display choices, centered discovery notification/history and departure clearing browser tests passed. Dashboard imagery unchanged. |
| Materials and Surface Tracker | Inventory/grades/trader families, details copy, tracking, location handoffs, source distinctions, persistence and responsive browser tests passed. Trade Planner remains in Materials. |
| Engineering | Planner/unlock graph, goals, manual pins, budget, live evidence and profile/restart isolation tests passed. Only contextual destination links changed. |
| Ships & Builds | Fleet, loadouts, stored filters, configuration, library/import/export, optimizer, dirty-draft protection, local 3D assets and replay/profile tests passed. Native exact module seller handoff and pending draft return passed. |
| Mining | Both modes, truthful report/prospect distinctions, search ranges, filters, seller handoff, modal behavior, consent and replay tests passed. New selected-system/body request opens the appropriate prospect context. |
| Commodities and alerts | Four workflows, source errors, scoped routes, clipboard, alerts and assistant tests passed. Station handoff reuses existing workspace. |
| HGE | Existing search logic/radii remain. Contextual faction links carry prediction context; no confirmed-drop claim added. |
| Traders and Components | Backend kinds, module catalog, exact stock identity and bounded search remain. Only sidebar destinations consolidate; legacy aliases and specialist links resolve into the relevant System Search mode. |
| Journals/database | Existing ingestion, replay, rotation, truncation, companion scoping, late-history recovery, balances and migrations pass Rust tests. No new production migration or user-journal write. |
| Updater | Production version/identity/config/feed and signing configuration unchanged. Preview is separately identified with updater installation disabled and no updater artifacts. |
| Assets/preferences | Original bundled images/models and reference screenshots retained. Existing preference keys unchanged; new local workspace key is versioned and scoped. Regenerated original regression captures preserved recoverably, not substituted for the original documentation images. |

## Delivery and limits

The installer and executable remain local under `.tools/system-preview/`; hashes and file sizes are in `system-search-preview-build.json`. The actual executable was tested, but the NSIS installer was not run automatically and is unsigned. Install/rollback steps and provider limits are in `SYSTEM-SEARCH-INTELLIGENCE.md`.

Community reports may be stale/incomplete, generic services may lack subtypes, and no live stock or complete body census is guaranteed. Sorting and ANY-service postfilters operate on a disclosed bounded page. Ordinary provider searches retain the existing 100 LY cap. Local bookmarks/itinerary are not game bookmarks/routes. Public publication and master merge require user approval after preview acceptance.
