# Ships & Builds Studio — Private Preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Historical preview acceptance record. The user subsequently approved production publication and the master update; see [v0.8.0 release report](RELEASE-0.8.0.md).

This upgrade keeps the existing ship catalog, fitting and engineering models, saved-build schema, journal projection and local model viewer. It replaces the three-tab interface with four views matching the supplied fleet, stored-module, build-planner and saved-build compositions.

Baseline: v0.6.1 production plus the local Mining Console and current-ship freshness fix. Branch: `codex/ships-builds-studio-redesign`. Nothing is merged into master or published. See [preservation audit](SHIPS-STUDIO-AUDIT.md).

## Using the four views

**My Fleet** has one selected ship with matching offline cinematic artwork and a compact, sortable fleet list. The main facts distinguish the current ship from stored/last-recorded observations. The loadout is grouped into core internals, optional internals, hardpoints and utilities. Unknown fields stay unknown; no completion percentage or ship role is inferred. View Ship Model opens the existing 2D/photo/3D viewer in a centered dialog, preserving its 30-second photo alternation, local GLB/STL storage, rotation, zoom and reset controls.

Create Empty Draft starts with an empty supported hull. Create From Recorded Loadout uses the existing SLEF slot/identity adapter. It flags missing or unsupported assignments and retains the original engineering observations in the draft's recorded source. Missing engineering quality is not replaced with a fabricated full-quality result. A completed observed grade starts with zero remaining rolls, and a fitted experimental effect is not charged again unless a different effect is selected. Partial or otherwise uncertain progress still requires review of the remaining-roll budget.

**Stored Modules** has a summary strip, combined module-type, size, system-location, engineering and text filters, sorting, an internally scrolling inventory and centered details. Names retain the existing class/rating conventions. Unknown transfer estimates remain Unknown, and known durations use hours/minutes. Plan Transfer is informational only. Use Base Fit In Build Draft offers compatible slots in the current draft, confirms replacement of an occupied draft slot, and copies only the catalog base fitting. It never moves or removes a recorded module. Details link to Components with the exact catalog identity.

**Build Planner** has a compact ship/build toolbar, all eight starter fits, six supported statistics, grouped collapsible slots, validation, material planning and the bounded FSD/power-plant optimizer. Select any slot to open Module Configuration. Its edits are temporary until Apply to Draft; Cancel, Escape and the close icon leave the draft unchanged. The modal supports compatible module selection, recorded stored-module base reuse, enabled state, priorities, supported blueprint grades, target rolls, editable per-grade remaining budgets, experimental material costs, capable engineers and material shortages. Engineers and Materials links carry context into the existing tools; returning preserves the draft and pending module edit in the current session.

The validation area exposes cargo/fuel loads, capacity, power priorities and warnings. The optimizer keeps the existing full-fit budget, minimum cargo and plant-power constraints. It offers a candidate for review and requires an explicit Apply; Discard leaves the draft unchanged. Notes and role labels are local planning metadata. Commodities/My Cargo and Mining shortcuts reuse the existing destinations.

**Saved Builds** has a searchable, hull-filtered and grouped library, matching thumbnails, load/edit, duplicate, exports, confirmed deletion and two-build comparison. The comparison presents supported numerical differences without assigning a universal “better” colour to ships with different roles. Material shortages link to the existing material details/locator. Saving over an existing owned plan requires confirmation; unassigned-local plans are copied into the current Commander's ownership rather than silently reassigned.

FrameShift JSON v1 and SLEF remain the supported formats. Imports receive a new draft ID so they cannot silently replace a saved plan. Multiple SLEF loadouts remain selectable. This does not add EDSY or Coriolis import adapters.

## State and data preservation

- Actual journal ships and stored inventory remain separate from draft configurations and saved plans.
- Drafts and selected views persist per Commander and simulated/live scope in a versioned local workspace. Drafts survive visiting other pages and restarting the app. Hull changes, presets, saved-build loading and imports ask before replacing dirty work.
- Existing SQLite saved-build rows remain compatible. Optional role, notes and timestamp fields require no schema migration. Backend save/delete operations enforce ownership, and replay continues to use its separate database.
- The original model IndexedDB names and per-hull identifiers are unchanged. Models stay local. No existing assets, models, goals or settings are cleared.
- Context handoffs reuse Engineering, Materials and Components. No second engineer/recipe or outfitting database is introduced.
- The sidebar, journal watcher, provider consent, Surface Tracker, Commodities, Mining, HGE and production updater behavior remain intact.

## Model boundaries

The existing evaluate(), compatibility, engineering-requirement, defense and optimizer functions are reused. Mass, power and FSD engineering use their documented full target-grade model. The defense model supports the existing unengineered shield/booster/Guardian additions and bulkhead/unengineered hull reinforcement scope. Unsupported resistance, SYS-pip, DPS, speed, rotation, thermal and experimental statistic effects remain NOT MODELLED. A maximum shield estimate is not remaining shield health.

Recorded engineering modifiers are preserved as evidence; the bounded draft model does not claim to reproduce every observed or factory-engineered modifier. Unsupported imported assignments retain warnings and prevent a complete-fit jump estimate. Applying a new catalog starter fit clears obsolete imported assignment warnings because the preset replaces those assignments explicitly.

## Visual acceptance and screenshots

The four references guide composition, dark navy panels, orange borders/active selections, cyan secondary data, compact rows and ship-specific artwork. Existing bundled images are used; the illustrated ships, example prices, sample fittings, percentages, engineer names and remote game actions are not copied as factual data.

Native screenshots use synthetic Commander/journal fixtures and include the actual Windows title bar. Each of these is captured at 1200×960, 1080×960 and 1920×1080 outer sizes:

| View | Primary 1200×960 | 1080×960 | 1920×1080 |
| --- | --- | --- | --- |
| My Fleet | [Open](screenshots/ships-studio/native/my-fleet-1200x960.png) | [Open](screenshots/ships-studio/native/my-fleet-1080x960.png) | [Open](screenshots/ships-studio/native/my-fleet-1920x1080.png) |
| Stored Modules | [Open](screenshots/ships-studio/native/stored-modules-1200x960.png) | [Open](screenshots/ships-studio/native/stored-modules-1080x960.png) | [Open](screenshots/ships-studio/native/stored-modules-1920x1080.png) |
| Build Planner | [Open](screenshots/ships-studio/native/build-planner-1200x960.png) | [Open](screenshots/ships-studio/native/build-planner-1080x960.png) | [Open](screenshots/ships-studio/native/build-planner-1920x1080.png) |
| Module Configuration | [Open](screenshots/ships-studio/native/module-configuration-1200x960.png) | [Open](screenshots/ships-studio/native/module-configuration-1080x960.png) | [Open](screenshots/ships-studio/native/module-configuration-1920x1080.png) |
| Engineering/materials scroll position | [Open](screenshots/ships-studio/native/module-engineering-materials-1200x960.png) | [Open](screenshots/ships-studio/native/module-engineering-materials-1080x960.png) | [Open](screenshots/ships-studio/native/module-engineering-materials-1920x1080.png) |
| Saved Builds | [Open](screenshots/ships-studio/native/saved-builds-1200x960.png) | [Open](screenshots/ships-studio/native/saved-builds-1080x960.png) | [Open](screenshots/ships-studio/native/saved-builds-1920x1080.png) |
| Build Comparison | [Open](screenshots/ships-studio/native/build-comparison-1200x960.png) | [Open](screenshots/ships-studio/native/build-comparison-1080x960.png) | [Open](screenshots/ships-studio/native/build-comparison-1920x1080.png) |

The implementation preserves the approved composition while using the current app chrome and existing artwork. Fleet rows and comparison cards were tightened after inspecting the native captures; panel headers were darkened. Long tables and small windows use internal scrolling or responsive stacking. The centered configuration dialog scrolls its contents while keeping Apply/Cancel accessible; an additional capture shows its engineering/materials section.

## Verification

TypeScript and the optimized Windows preview build passed. All **344 frontend tests across 46 files** and **54 Rust tests** passed. A **64-test full browser regression** passed, followed by **13 focused checks** after the recorded-engineering material-budget correction and **eight final Ships Studio checks** including unknown storage locations. These are overlapping suites, not 85 distinct browser scenarios.

See [native verification](ships-studio-native-verification.json) and the [build receipt](ships-studio-preview-build.json) for exact artifact hashes and measured Windows client/outer dimensions. Browser coverage includes all eight supported client sizes, live context updates, transactional edits, real grade-one limits, model import/persistence, JSON/SLEF file round-trips, optimizer review, dirty-draft protection, library operations and Commander/replay separation. Rust tests verify saved-build ownership and that mutations leave journal ship state untouched. The full browser regression covers the existing specialist pages and dashboard.

Early testing caught popup grid rows collapsing the materials table, narrow grid minimum-width overflow and old viewer test selectors. These were corrected. The material-artwork regression helper now makes newly replaced offscreen images eager during polling, preserving its complete image checks. Original regression captures are kept in recoverable local stashes; original assets are retained byte-for-byte.

## Installation and rollback

Local preview: **0.8.0-preview.1**, application identity `com.frameshift.command.ships-preview`.

Installer: `.tools/ships-preview/FrameShift Command Ships Preview_0.8.0-preview.1_x64-setup.exe`.

Size: 48,991,956 bytes. SHA-256: `42ED92EB363327CA1DA9E70F9FCC3D1679CD6DB307B0939147755642D6BA9049`.

Close any Ships Preview instance, then run this installer. Connect Elite Dangerous journals through Settings. The preview reads those files without modifying them and stores its own SQLite database, layouts, saved builds and WebView data. Production and Mining Preview remain separate. Existing production saved builds and imported models remain untouched; export/import a build or import the same local mesh into this isolated preview when needed for testing.

To roll back, close or uninstall Ships Preview and open production 0.6.1. No production database restoration is required. Production automatic update installation is disabled in this preview, and no public feed, public repository or release is changed.

## Known limitations and user acceptance

- This is a local private preview. It has not been merged or published, and no production update was pushed.
- The packaged executable is tested directly. The installer is built but not executed by the test harness; installation/uninstallation and live gameplay acceptance remain user checks. Authenticode signing is not configured.
- The retained fitting models have the limits described above. Stored-module reuse copies a compatible base fit and does not reproduce observed engineering automatically.
- Transfer estimates, storage stations, metadata and inventory coverage depend on the journal snapshot. Missing observations remain Unknown. No in-game ship purchase, module transfer, fitting or engineering action is performed.
- SLEF represents supported loadout fields; FrameShift JSON retains the richer draft metadata and observed-source record. Neither format is advertised as an EDSY/Coriolis adapter.
- Physical-monitor DPI configurations beyond the tested native viewport sizes remain a user check.

User review and explicit approval are required before merging or publishing this upgrade.

## Changes and review references

- `3050e6c`: preservation audit before implementation.
- `9bf6030`: four functional views, transactional module editor, scoped draft persistence, shared handoffs, saved-build ownership/deletion, preview configuration and automated coverage.
- `9649d35`: exclude unknown systems from known storage-location summaries, with a live-state UI regression.
- `src/components/studio/` contains the focused fleet, stored inventory, planner, configuration dialog, saved comparison, artwork and material-requirement components. `ShipBuilder.tsx` coordinates them.
- `src/lib/ships-studio.ts` owns scoped draft UI state and journal-to-draft normalization. `studio-navigation.ts` carries validated, scoped context into the existing specialist pages.
- `builder.ts` retains the existing numerical models and adds observed experimental-effect budget provenance, zero-completed-roll handling and imported metadata validation.
- `App.tsx`, `Components.tsx`, `MaterialsPage.tsx` and `EngineeringWorkbench.tsx` preserve existing routes while accepting relevant handoffs. Saved-build refreshes cannot populate another Commander's context after a delayed request.
- `db.rs`, `desktop.rs` and `bridge.ts` provide ownership-safe saved-plan mutation and keep replay databases separate.
- `tauri.ships-preview.conf.json` and `build-ships-preview.ps1` create the isolated local preview. `ships-studio-smoke.mjs` verifies native journal-to-UI and SQLite behavior and captures the reference layouts.

The original 257 public assets and 186 reference images remain byte-for-byte unchanged. No new raster assets or remote artwork dependencies were introduced.
