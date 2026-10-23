# Powerplay preview acceptance — 23 October 2026

## Delivered scope

**0.10.0-powerplay-preview.1** on `codex/powerplay-operations-preview`, based on approved production 0.9.1 (`a25a0bb`). Core implementation: `a1652bb`; responsive UI, navigation, workspace persistence and preview isolation: `302782c`.

My Power, Systems, Targets and Strategy are functional native app views. The external-only capabilities listed below remain unavailable and are not represented as completed integrations. Production master, the release repositories, update feeds and the separate Explorer branches were not changed.

## Automated results

| Check | Result |
| --- | --- |
| TypeScript (`npm run check`, also executed by preview build) | Passed |
| Frontend (`npm run test -- --reporter=dot`) | 384 passed, 51 files |
| Rust core (`cargo test --lib`) | 60 passed |
| Full browser regression (`npx playwright test --workers=2 --reporter=dot`) | 93 passed |
| Final Powerplay/sidebar browser checks after native header and navigation fixes | 15 passed |
| Packaged Windows preview (`node scripts/powerplay-smoke.mjs`) | Passed; 56 recorded measurements |
| Windows NSIS preview build | Passed, unsigned installer |
| Whitespace/diff checks | Passed |

The full browser suite covers existing Dashboard, System Search, HGE, Materials, Engineers, Ships & Builds, Mining, Commodities, Market Alerts, Settings, updater and navigation paths. A focused navigation assertion preserves the existing Galaxy Map page when adding Powerplay.

The Rust/TypeScript tests cover total-versus-delta reconciliation, duplicates, negative corrections, unknown baselines, collection/delivery, switching/defection/leaving, Legacy records, profile separation, historical import, restart/backfill, preserved credits/materials/checkpoints/preferences, progression references, UTC ticks, support distances, alternate anchors, stale records and missing provider coverage. Browser checks cover local filtering, clipboard, modal details, saving/removing targets, persisted notes/priority/internal view, System Search handoff, empty/error/replay states and weekly expiration without clearing merits.

A restricted-sandbox unit-test attempt could not write its temporary transform cache; rerunning with normal Windows permissions passed all 384 tests. The initial full-browser sidebar failure was the old expected menu omitting the new Powerplay entry; the expectation and content checks were updated before the passing runs.

## Native functional acceptance

The packaged app ran with an isolated developer data override, WebView folder and **synthetic journals only**. It imported 1,000 older systems, detailed PP2 observations and 300 merit-total events. Starting from 247,000 merits, 300 successive +10 balance changes ended at 250,000, despite deliberately different MeritsGained fields. Collect/deliver events did not add merits. Indexed history returned the complete 300-event count with 50-row pagination while the projection retained only its bounded recent list.

Appending a real watched-file event updated the UI/backend to 250,100 merits and a rival system controller without changing the Commander's Aisling pledge. The harness checked notes in SQLite, switching to an unpledged second profile and back, rejection of invalid-profile writes, replay/live guards, returning from replay, and persistence after terminating/restarting the packaged app. Imported journal bytes were unchanged; the deliberately supplied production-data path was never used. `get_build_info` confirmed the isolated identifier and `updatesEnabled=false`.

All four views passed at each requested **outer Windows window** size:

| Outer window | Measured WebView client |
| --- | --- |
| 1920 × 1080 | 1904 × 1041 |
| 1600 × 900 | 1584 × 861 |
| 1366 × 768 | 1350 × 729 |
| 1200 × 960 | 1184 × 921 |
| 1080 × 960 | 1064 × 921 |
| 900 × 900 | 884 × 861 |
| 760 × 1000 | 744 × 961 |
| 560 × 600 | 544 × 561 |

No horizontal page overflow was detected. Detailed native dimensions and centered-modal checks are in [the native report](powerplay-native-verification.json). A native-only 900-pixel overflow caused by the duplicated long preview version was fixed before the final passing run. At narrow sizes, the rail, stacked panels, scrolling and wrapping preserve access; content is not forced above the fold.

## Visual comparison and screenshots

These are actual Windows PrintWindow captures of the packaged application, using clearly named SYNTHETIC test data. Existing bundled art is decorative and does not assert that a depicted station belongs to the selected system.

- [My Power, 1200 × 960](screenshots/powerplay/My-Power-1200x960.png): cinematic title/tabs, pledged-Power panel, rank/merits/progress, compact activity left and current-system/rewards right. Generic original icon replaces unlicensed portraits/logos.
- [Systems, 1200 × 960](screenshots/powerplay/Systems-1200x960.png): filters, orange selected row, compact list and cyan selected-system intelligence. Unknown fields remain visible as unknown.
- [Targets, 1200 × 960](screenshots/powerplay/Targets-1200x960.png): target list/details share the Systems hierarchy; rule/user evidence remains explicit. [Saved target](screenshots/powerplay/Saved-Target-1200x960.png) and [scrolled notes/priority](screenshots/powerplay/Saved-Target-Notes-1200x960.png) show the local plan workflow.
- [Strategy, 1200 × 960](screenshots/powerplay/Strategy-1200x960.png): selected-system control above the interactive network and assessment. Replacing the extra results table with a compact selector brings the graph into view. Layout is schematic; links retain true 3D distance. No fictional influence forecast is shown.
- [Centered system modal](screenshots/powerplay/System-Detail-Modal-1200x960.png).
- [No journal](screenshots/powerplay/No-Journal-1200x960.png), [no pledge](screenshots/powerplay/No-Pledge-1200x960.png), [no external provider](screenshots/powerplay/No-External-Provider-1200x960.png).
- [900 × 900 rail layout](screenshots/powerplay/Strategy-layout-900x900.png), [560 × 600 minimum](screenshots/powerplay/My-Power-layout-560x600.png).

The approved hierarchy, dark navy panels, fine orange borders, cyan data, orange active tabs and compact rows are retained. Desktop proportions adapt for the half-monitor window rather than shrinking all typography to reproduce the larger illustrative screenshots. No screenshot identity, system count, rank or invented strategic percentage is hardcoded into the application.

## Limits and remaining integration work

- No authorised searchable galaxy-wide PP2 provider/API/licence was established. No EDPowerPlay dataset/backend, EDDN receiver/uploader or silent external request was added. Search works on available personal observations and saved records. See [the source/licensing audit](powerplay-sources.md).
- Coverage is incomplete. The strategy model reports loss of *known* support, not guaranteed territorial collapse, a recursive complete-galaxy cascade or success odds. It excludes stale observations and has bounded visible nodes/links.
- The versioned rank model and rank-34 signature-module list are limited references. In-game rank remains authoritative. Complete perks, care packages, stock and current cycle identifiers are not invented. Module lookup links appear only when a matching existing catalog module is available.
- Personal journal merit events can lack exact activity/system attribution. Those fields remain Unattributed. Local control counters are separate from personal merits and galactic influence.
- No third-party Power portraits/logos are redistributed. Existing FrameShift space/station art and generic original icons provide the visual treatment.
- The Vite build retains its existing large-chunk warning. Native automation emitted a non-fatal Edge driver compatibility warning; assertions and captures passed. The NSIS installer compiled and its distinct product/uninstall identity was inspected; the installer wizard itself was not run on the user's installed application environment.

## Build and review

[Build receipt and SHA-256](powerplay-preview-build.json). [Installation/user guide and rollback](powerplay-preview-guide.md). Installer and all native screenshots are available locally in `.tools/powerplay/delivery/` and are not committed as release binaries. The source and synthetic acceptance material contain no user journals or credentials.

Stop at this preview. Production merge, stable/public publication and updater-feed changes require a later user request.
