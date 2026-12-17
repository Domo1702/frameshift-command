# Explorer private preview acceptance

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Version: **0.10.0-preview.1**. Build source: **75c077d98de1db527e210edf927689de661137c2**.

Private branch: [codex/explorer-exobiology-operations](https://github.com/Domo1702/frameshift-command/tree/codex/explorer-exobiology-operations).

Baseline production/master: v0.9.0, `de5c770beb5963b33562481661ae1147164c7d86`. No merge, public release, production installer replacement or updater-feed publication.

## Delivered

- Explorer under Operations, with Overview, Active Route, System & Bodies and Exobiology.
- Automatic ordered NavRoute detection, address-first progression, replacement/clearing, carrier/skipped-waypoint reconciliation and restart recovery.
- Separate CSV imports and local destination lists; validated UTF-8/BOM/quoted CSV, system copying and personal CSV export.
- Incremental FSS/DSS/body/organic observations, indexed SQLite persistence, targeted backward-compatible projection upgrade and source-aware body details.
- Real organic Log/Sample/Analyse progress, conservative evidence classifications and versioned personal-analogue predictions. Supported base reward/diversity-distance facts retain Apache-2.0 attribution.
- Sampling compass with actual recorded positions, spherical distances and missing/wrong-body/stale-data guards; compact native pop-out. Separate Materials target/geometry preserved.
- Confirmed sales, conservative recorded estimates, searchable history/checklist, configurable deduplicated alerts, System Search handoff and compact Dashboard route entry.

## Validation

| Check | Result |
|---|---|
| TypeScript | Passed |
| Frontend regression suite | 382 tests / 50 files passed |
| Rust regression suite | 66 tests passed |
| Full established browser suite | 91 tests passed |
| Final focused Explorer browser suite | 13 tests passed; overlaps the full run and adds the live-notification case |
| Packaged native acceptance | 11 scenario groups passed; 42 unique screenshots from 43 capture operations |
| Production assets | No files under `public/` changed |
| Original journals during import | Byte-for-byte preserved |
| Preview identity/updater | `com.frameshift.command.explorer-preview`; production update installation disabled |

Native scenarios cover 1,000 visited systems, a 70-waypoint route, real Tauri commands/SQLite, live appended synthetic journal events, Status position capture, carrier skipping, route replacement/clear, analysis/sales, deduplicated reimport, restart persistence, replay isolation and both tracker window lifecycles. Final tab-switch measurements were 165–221 ms in the native harness, including its deliberate 100 ms geometry-stability pause.

All four views and Body Details were captured at **1920×1080, 1600×900, 1366×768, 1200×960, 1080×960, 900×900, 760×1000 and 560×600 outer window sizes**. The primary 1200×960 outer window has an actual 1184×921 client area on the test Windows configuration. All tested layouts avoided page-level horizontal overflow. Tables have their own accessible scroll areas; compact content does not stretch to fill tall windows.

Visual review refined the primary three-column overview, moved the ordered route list beneath Route File beside route intelligence, and kept separation guidance visible in the compact pop-out. The approved references supply the hierarchy and styling; fictional species/probabilities/terrain maps are not reproduced as game data.

## Files and reviewable commits

- `15e5b13`: journal domain/index/migration, route progression, shared body observations, organic evidence and licensing audit.
- `ebb0704`: four-view responsive workspace, shared tracker extension, notifications and isolated preview build.
- `8450183`: parent-planet preservation for ring scans, precise biology notification evidence and final control tests.
- `75c077d`: reference-aligned route layout and compact readable route controls.

Main changes: `src-tauri/src/explorer.rs`, `explorer_tests.rs`, `db.rs`, `journal.rs`, `state.rs`, `surface.rs`, `desktop.rs`, additive migration `002_explorer.sql`; `src/components/ExplorerOperations.tsx` and `components/explorer/*`; `src/lib/explorer*`, shared surface client/navigation and existing System Search body normalization; App/sidebar and a small conditional Dashboard entry. Preview configuration/build script, browser/native fixtures and focused tests are included. Existing production version, signing settings, release scripts and artwork remain unchanged.

## Private delivery

The local private delivery folder is **`.tools/explorer/delivery/`**. It contains:

- `FrameShift Command Explorer Preview_0.10.0-preview.1_x64-setup.exe` — 49,082,336 bytes.
- `SHA256SUMS.txt`, `acceptance.json`, `native-acceptance.json`, `README.md` and the bundled factual-data license.
- `screenshots/` with all 42 unique native captures, including `overview-1200x960.png`, `route-1200x960.png`, `body-details-1200x960.png`, `exobiology-1200x960.png`, `sampling-1200x960.png` and `compact-exobiology-tracker.png`. One exobiology view was refreshed after its Status update, replacing that image during the 43 capture operations.

Installer SHA-256: `cb1cf210855ed01e1a3a129bb57cd00bd3280a68e9aef6338a4a1f0e2d89a8d0`. This is an unsigned private preview. The installer is provided locally for acceptance; no GitHub release or public binary was published.

## Limitations and release gate

Read [the guide](explorer-preview-guide.md) for detailed data assumptions, installation and safe rollback. The initial predictor uses personal analogues rather than a complete universal species model. Missing historical positions/data remain Unknown. Regional Codex completeness and actual terrain maps are unavailable. Partial sales/history cannot establish an exact unsold/loss ledger, and no discovery bonus is inferred.

Acceptance used synthetic fixtures rather than the user's live gameplay data. The user must test this private preview in-game before approving a production merge or release.
