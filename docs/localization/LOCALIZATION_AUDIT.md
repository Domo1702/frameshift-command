# FrameShift 2.0.0 localization audit

## Baseline and evidence

The audit started with the clean `2.0.0` checkout at `fad41ba`, eight commits behind `origin/2.0.0` at `af8c9e13b697188a60148afbf04380490bb907aa`. The newer snapshot includes the Supertonic 3 merge and Preview installer work, so it is the baseline for the architecture and inventory. The audit inspected a read-only Git snapshot outside the working tree. A read-only GitHub comparison confirmed that `af8c9e1` matched the live development branch. During L1 preparation, the local branch fast-forwarded to that commit and all 12 localization documents were preserved.

Repository references in these documents are paths at the audited snapshot. To inspect a file that differs from or is absent in the checkout, use `git show origin/2.0.0:path/to/file`. Read `AGENTS.md`, `CODING_STANDARD.md`, `ARCHITECTURE.md`, `docs/PREVIEW.md`, `docs/PREVIEW-BUILDER.md`, and the integration, HUD and voice documents alongside their implementations. The user restricted the phase to uncommitted localization documentation.

## Current ownership and reuse

| Surface | Evidence and reusable parts | Localization work |
| --- | --- | --- |
| React shell, entry and settings | `src/main.tsx` picks the view and hydrates SQLite-backed Zustand stores before render. `src/App.tsx`, `src/lib/types.ts`, `src/lib/routed-tab.ts` and `src/components/Settings.tsx` own navigation, stable page/tab values and settings sections. | Initialize one i18n instance per webview before rendering. Add translated labels to existing IDs, including aria and descriptions, and a shared locale bootstrap. |
| Dashboard and commander | `CommandOverview.tsx`, `ConsoleSystem.tsx`, `DockedLocation.tsx`, `FleetCarrier.tsx`, `src/components/studio/`, `Inventory.tsx`. | Labels, fallback values, explanations, context/dialog text, tables, names and formatters. Keep custom ship, station, system and pilot names intact. |
| Mining, exploration and exobiology | `MiningOperations.tsx`, `MiningLocations.tsx`, `ExplorerOperations.tsx`, `src/components/explorer/`, `mining_intel.rs`, `explorer.rs`, `explorer_notices.rs`, `hud_exobiology.rs`. | Translate full status/estimate/evidence and count phrases while retaining confidence, unit semantics, dates and canonical IDs. |
| Combat, HGE and engineering | `CombatCommand.tsx`, `HgeOperations.tsx`, `EngineeringWorkbench.tsx`, `MaterialsPage.tsx`, `combat_intel.rs`, `combat_rewards.rs`, `alert_rules.rs`. | Translate grades, conditions, labels, warnings and HGE confidence. Keep recipes, thresholds and matching canonical. |
| Markets, navigation, missions and Powerplay | `Commodities.tsx`, `TradePlanner.tsx`, `MarketAlerts.tsx`, `NavigationWorkspace.tsx`, `MissionRoute.tsx`, `src/components/powerplay/`, corresponding Rust modules and bundled reference data. | Localize filters, sorting labels, status, route summaries, trade amounts and provenance. Never use translated labels as route, filter or provider values. |
| Tauri boundary | `src/lib/bridge.ts`, `command-error.ts`, `src-tauri/src/error.rs`, `desktop.rs`, command modules, generated `src/lib/generated/`. | Keep error code and old message for compatibility while introducing typed presentation details. Audit generic error conversions and renderer recovery separately from logs. |
| Journal and catalogues | `journal.rs`, `state.rs`, `db.rs`, `journal_fields.rs`, `reference_data.rs`, `src/lib/catalog.ts`, `data/name-sources.json`. | Preserve source-file provenance for game language and `_Localised` values. Add presentation terminology with aliases indexed back to IDs. |
| Webview overlays and native Tactical HUD | `src/main.tsx`, `surface.rs`, `explorer_overlay.rs`, `carrier_overlay.rs`, `navigation_overlay.rs`, `hud_telemetry.rs`, `tactical_hud_desktop.rs`, `native/tactical-hud/`. | Synchronize locale changes, render native strings in Rust, validate Unicode, fit text and preserve update cadence. |
| Notifications and voice | `Notifications.tsx`, `notification-core.ts`, `notifications.ts`, `hud_notifications.rs`, `voice_core.rs`, `voice.rs`, `speech_local.rs`, `speech_elite_intel.rs`. | Migrate message identity away from rendered text, preserve prioritization and deduplication, and converge speech on the local Supertonic path. |
| Shell, onboarding, installer and help | `Settings.tsx`, `App.tsx`, `index.html`, `src-tauri/tauri*.conf.json`, `docs/USER-GUIDE.md`. | First-run/journal connection copy is embedded in the shell/settings. Package metadata and NSIS strings have their own build boundary. Localize approved help by document/section. |

Paths abbreviated in the table are relative to `src/components`, `src/lib` or `src-tauri/src` according to extension and owner. See the [string inventory](LOCALIZATION_STRING_INVENTORY.md) for precise file paths and lines.

## Settings and persistence

`src-tauri/migrations/001_initial.sql` defines `preferences(key, data)`, journal events, checkpoints, projections, diagnostics, saved builds and external cache. Migrations 002–006 add Explorer and Powerplay records, indexes and split projection storage, and remove the old commander-profile table. `src/lib/settings-storage.ts` reads/writes UI preference entries, `src/lib/preferences.ts` wraps preference IPC, and `desktop.rs` validates generic writes and backend-reserved keys. Voice uses `voice_announcements_v1` and `voice_library_v1`. Discovery settings and histories use `notifications_settings_v1` and per-scope `notifications_history_v1:<scope>`. The existing table supports the proposed language preferences without a SQL schema change.

Existing language-related behavior consists of game-supplied display names, canonical-name helpers, mixed explicit/browser-default number and date formatting, a speech language constant, and a language-aware speech cache key. `index.html` sets `lang="en"`. The scan found no central application translator, six-locale catalogue, per-window locale revision or journal-language preference. The repository provides React notifications and game/desktop overlay views. Searches found no registered application-owned native tray menu or OS toast plugin in this snapshot. System-owned title bars, native file dialogs and installer stock copy have independent platform behavior.

## Risks that affect sequencing

- The pre-audit checkout predated the voice merge. Keep model metadata and speech evidence pinned to the same commit when validating a later build.
- Speech branches in `voice_core.rs::scripts` use title checks such as `route updat`, `merit` and `Biological signals confirmed`. Some content flows carry already-assembled labels without game-locale provenance. Preserve these older contracts until event IDs and compatibility paths are covered by tests.
- The X11 HUD draws ASCII glyphs. Running the same renderer through XWayland inherits that limit.
- Current model delivery uses an explicit download or archive import. First-run offline speech requires the archives or a separate, approved redistribution decision.
- Closing the main Tauri window exits the app. A background speech or native toast service after application exit would be a lifecycle feature beyond localization.
- Test and receipt evidence is historical. The benchmark figures in the older voice appendix describe the prior engine. The Phase L0 audit did not launch FrameShift, run installers or access user journals.

Read the [Phase L0 report](LOCALIZATION_PHASE_L0_REPORT.md) for gates and remaining verification.
