# Engineering Planner private preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Version: **0.3.0-preview.2**. Private branch: [feature/engineer-unlock-planner-preview](https://github.com/Domo1702/frameshift-command/tree/feature/engineer-unlock-planner-preview).

This branch continues the approved dashboard preview. Production remains v0.2.7; `master` and the public releases repository/feed are unchanged. The engineering preview has its own application identity, SQLite database, WebView settings and credential namespace: `com.frameshift.command.engineering-preview`. It can coexist with production and the earlier dashboard preview. Production updater checks and installation are disabled.

## Implemented

- Engineers retains its existing **Overview**, portraits, distances, journal progress, service grades, reference locations and manual pins. New internal tabs are **Engineering Planner**, **Unlock Tree** and **Pinned Blueprints**.
- The graph covers **25 ship engineers and 13 Odyssey engineers**, with separate views, 12 focus choices and Jump Range / FSD as the initial focus. It includes the real referral ancestors of relevant engineers. Independent roots are alternatives, never an invented referral chain. Solid connectors are actual dependencies; dashed suggestion cards are advisory. Yi Shen requires all three Colonia referrals.
- Selecting a node updates the details, distance, full service list, maximum grades, manual pin and requirement checklist. Keyboard users can select nodes with Tab/Enter; the graph has its own accessible scroll region. Details stack below the tree in narrow windows; guidance collapses automatically at narrow widths and remains user-toggleable.
- Access follows journal `EngineerProgress` records, including Invited, Acquainted, Unlocked and Barred. Missing access history remains Unknown. Rank-only updates preserve the last explicit access state. Each requirement distinguishes journal evidence, derived past access, manual records and unknown conditions. Manual checks never unlock an engineer in game or in the journal projection.
- Known rank, lifetime travel/trading/mining statistics and absolute engineer contribution totals support calculable progress and shortages. Permits, local reputation, uncertain bond thresholds and other unestablished conditions remain explicit manual/unknown checks. Conflicting manual and journal evidence is visible; saved manual notes are retained.
- The blueprint planner offers compatible recorded loadout/stored modules, local build assignments and explicitly unowned catalog planning targets. Ship material budgets use the **same recipe calculation as the ship builder**. Remaining rolls are editable estimates; experimental costs are displayed separately as fixed costs. A user action can initialize a budget from a recorded module’s grade/quality; this never silently replaces a saved budget.
- Odyssey modifications use reference-verified, equipment-specific fixed costs for three suits and eleven weapons. They do not invent graded engineer access or experimental effects. Inventory is read from available locker/backpack snapshots; unknown inventory is not assumed zero.
- Goals support create/edit/pause/resume/local completion/reopen/remove, engineer/focus paths, module upgrades and saved ship-build engineering. Material deficits and possible recorded-stock trader conversions recalculate with inventory. Matching ship/slot journal engineering activity updates the goal’s recorded progress. Guidance considers actual access, workshop grade, shortages and unknown stock before proposing a visit.
- Copy System, Materials/Trade Planner, Traders, Galaxy information, engineer selection, manual pins and linked build opening work through existing app functionality. No direct game-map control, game inventory/loadout writes or authenticated Inara account access is introduced.
- Goals/checklists persist in existing SQLite preferences, separately keyed per Commander, Live/Legacy and replay. Invalid saved planner data is preserved and blocks overwriting until loading succeeds. An idempotent projection upgrade backfills engineering evidence from retained events without changing inventory, builds, saved goals, pins or journal checkpoints.

## Source audit

Reference review date: **2026-10-14**. The existing central engineer reference and service catalog remain the source of names, systems, bases, unlock conditions and capabilities; the planner does not maintain a competing engineer database.

- [Inara public engineer index](https://inara.cz/elite/engineers/): names, bases, specialties, maximum service grades, discovery/referral conditions and separate Odyssey access/referral tasks. Ship referral grades are described as G3–G4; a parent’s rank alone never proves a child’s invitation. Juri Ishmaak and Colonel Bris Dekker bond-threshold alternatives remain unresolved instead of choosing an unsupported number.
- [Inara public equipment blueprint index](https://inara.cz/elite/blueprints/): the equipment-specific public pages linked there provide the fixed-cost factual data in `data/personal-engineering.json`. Each entry retains its page URL and the dataset retains its verification date. There are 219 cost entries across 14 equipment types: 163 modifications offered by the planner, plus 56 documented equipment grade upgrades. The latter are retained reference facts and are **not presented as engineer modifications**; grade upgrades belong to Pioneer Supplies.
- [EDCD Coriolis data](https://github.com/EDCD/coriolis-data): existing ship catalog, retrieved 2026-10-11 at `0db9234b5b9ce8c939ea84133d7ce336eea88e27`; 87 engineering module groups and 81 blueprint keys. The shared budget helper reads these existing recipes and experimental costs.
- [Frontier Journal Manual](https://hosting.zaonce.net/community/journal/v20/Journal_Manual_v20.pdf): documented EngineerProgress, EngineerContribution/TotalQuantity, Statistics, Loadout and EngineerCraft fields. The implementation uses retained extensible JSON, not guessed lifetime totals from partial session history.

Only public reference facts were reviewed. Runtime use is offline for these catalogs; it does not scrape Inara or use an invented API integration. Reference facts are distinct from actual Commander journal evidence.

## Validation

- TypeScript: `npm run check` passed.
- Frontend: **136 tests in 34 files** passed, including independent referral roots/branching, all 38 engineers, access states, absolute contributions, uncertainty, manual conflicts, lifetime counters, compatible/shared recipes, fixed Odyssey costs, unknown stock, per-profile storage, matched module progress and failed-loading protection.
- Rust: **38 tests** passed, including safe/idempotent engineering backfill and rank-only access retention, alongside existing journal, inventory, provider and replay regressions.
- Edge: **13 relevant browser flows** passed for engineering responsiveness/goals/pins, existing Engineers/pins, ship planning/SLEF, Materials, navigation/replay/layout persistence and the redesigned dashboard. The engineering flows were rechecked after final guidance changes.
- Normal and preview frontend builds passed. The isolated Windows x64 NSIS preview was built successfully. The packaged executable was tested through native Tauri IPC, actual SQLite, synthetic journal watching and the real Windows clipboard (original clipboard contents restored).
- Native QA verifies all eight window sizes, matching module activity, manual conflict handling, Commander/Live/Legacy/replay isolation, actual native shutdown/restart and unchanged synthetic journal bytes. See [native verification](engineering-native-verification.json).

Actual outer windows and measured client viewports at 100% Windows scaling:

| Outer window | Client viewport |
| --- | --- |
| 1920 × 1080 | 1904 × 1041 |
| 1600 × 900 | 1584 × 861 |
| 1366 × 768 | 1350 × 729 |
| 1080 × 1920 | 1064 × 1881 |
| **1080 × 960** | **1064 × 921** |
| 900 × 900 | 884 × 861 |
| 760 × 1000 | 744 × 961 |
| 576 × 639, minimum outer window | 560 × 600, minimum client viewport |

No unintended horizontal page scrolling, overlapping columns or clipped controls was detected. Horizontal/vertical scrolling inside the graph is intentional. Screenshots contain **synthetic test data only**.

## Screenshots

Landscape planner / tree:

![Landscape Engineering Planner](screenshots/engineering/planner-1920x1080.png)
![Landscape engineering materials](screenshots/engineering/planner-budget-1920x1080.png)
![Landscape Unlock Tree](screenshots/engineering/tree-1920x1080.png)

Primary half-portrait window:

![1080 × 960 Engineering Planner](screenshots/engineering/planner-1080x960.png)
![1080 × 960 engineering materials](screenshots/engineering/planner-budget-1080x960.png)
![1080 × 960 selected engineer requirements](screenshots/engineering/tree-details-1080x960.png)

All requested layouts are captured in `docs/screenshots/engineering/` and in the optional private QA ZIP.

## Install and rollback

1. Sign into the GitHub account with access to the private source repository. Open the [private preview download](https://github.com/Domo1702/frameshift-command/releases/tag/v0.3.0-preview.2) and download `FrameShift.Command.Engineering.Preview_0.3.0-preview.2_x64-setup.exe`.
2. Run the installer for **FrameShift Command Engineering Preview**. This is a distinct application, not a production update. The build is unsigned; Windows may show a SmartScreen prompt. Checksums are supplied with the private assets.
3. Open the engineering preview, choose your existing Elite Dangerous journal folder in Settings, and allow the read-only import to finish. The new preview starts with its own preferences and database; reconnecting imports game journal evidence without copying production plans or credentials.
4. Open Engineers → Engineering Planner or Unlock Tree. Save a local goal, verify an unknown requirement manually where needed, and check the real game against the displayed source/evidence. The user's 1080 × 960 outer window is the primary portrait target.
5. To roll back, close/uninstall **FrameShift Command Engineering Preview** and open the existing production application. Production data needs no restoration. To retain preview goals for later tests, keep its separate `%APPDATA%\com.frameshift.command.engineering-preview` data folder. Do not copy this preview database over production.

The installer was generated; automated native QA exercised its packaged executable directly. Installing/uninstalling the NSIS package interactively and physical-monitor/live-game acceptance remain user tests. No signing credentials were requested or exposed.

## Known limitations / release gate

- Journal history does not establish every permit, reputation, activity or referral donation condition. These remain manual/unknown, with their precise reference conditions displayed.
- Cached loadouts, statistics and material snapshots describe observation time. Remaining roll counts are estimates under user control, and goal completion is local until suitable journal evidence establishes the game state.
- Recipes and grade choices are limited to compatible, verified bundled data. New unsupported catalog recipes are not invented. Odyssey gear ownership/available modification slots and actual Pioneer Supplies grade upgrades are not inferred by this engineer modification planner.
- Suggested order uses real prerequisites, recorded access/checks and straight-line distance; it does not guarantee a travel route or a commodity/vendor stock source. Existing Trader/Galaxy searches retain their provider-consent controls.
- Other DPI scales, a physical rotated 24-inch monitor, screen-reader experience and live-game unlock journeys still need user acceptance. Existing large Vite chunk warnings remain non-blocking.
- **Private preview only. Do not merge to master, publish publicly, change the production feed or modify `frameshift-command-releases` without explicit user approval.**
