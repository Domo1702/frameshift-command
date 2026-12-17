# Explorer Preview — 0.10.0-preview.1

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


> Historical standalone preview guide. Superseded by the [shared Preview](PREVIEW.md), which includes Explorer/Exobiology and Powerplay together.

This is a private acceptance build from `codex/explorer-exobiology-operations`, based on stable v0.9.0. It does not replace production, install production updates, write journal files or publish data. No master merge, public release or update-feed change has been performed.

## Install and test

1. Run `FrameShift Command Explorer Preview_0.10.0-preview.1_x64-setup.exe`. Keep its separate Explorer Preview installation directory.
2. Launch **FrameShift Command Explorer Preview**. Its default SQLite/preferences/WebView directory is scoped to `com.frameshift.command.explorer-preview`, separate from `com.frameshift.command` production storage.
3. In Settings, connect the normal Elite Dangerous journal directory. The first import reconstructs personal observations. Files are read only.
4. Open **Operations → Explorer**. Plot a route in the game's Galaxy Map. **Active Route → In-game Route** should populate from NavRoute.json automatically. Copy buttons copy system names; nothing plots or controls the game.
5. Scan with FSS and DSS to populate **System & Bodies**. Body details provide physical facts, scan/mapping evidence, composition and biological signals.
6. Use the in-game sampler. **Exobiology** shows journal Log/Sample/Analyse progress. Select an observed species and open Surface Tracker or its compact pop-out. Current coordinates, heading, radius, correct body and fresh Status.json are required for distance guidance. The game's sampler remains authoritative.
7. Import a Spansh CSV or add local destinations in **Active Route**. These remain separate from the game's route. **History & Discoveries** provides search, recorded-date/category filters, checklist, sales and personal CSV export.

## Data and interpretation

- Journal observations, estimates and confirmed sales are separate. Empty coverage means Unknown, not an empty planetary system.
- Personally scanned/mapped status requires journal events. Existing System Search remains available for consent-controlled community lookups, bookmarks, local notes and supported Galaxy Map records.
- The initial prediction model is deliberately conservative: confirmed genus/species plus POSSIBLE personal analogues with matching recorded conditions. It is not a complete universal species predictor; new Commanders with little biological history will see few suggestions. No probability or variant is invented. Full regional Codex completion is unavailable.
- Biological values are versioned base estimates for supported identifiers. Bonuses are included only in confirmed sale proceeds. Unsupported/new identifiers remain Unknown.
- Cartographic estimates are conservative standard baselines. Discovery, first mapping and settlement-specific adjustments are excluded. Terraformability assumes a full contribution. Values are estimates, not credits already earned.
- Partial sales/history cannot establish an exact unsold ledger. Older estimates are excluded at the latest relevant sale/death boundary rather than assigned to guessed body/sale matches. A death record does not establish a quantified loss or recovered balance.
- Historical organic events normally lack coordinates. Positions are recorded only when a fresh same-body Status observation was available at sampling time. Missing positions remain missing. Compass drawings are schematic, not terrain maps; distant samples sit at the chart rim.
- Existing artwork is thematic. No terrain maps, actual organism photographs, first-footfall chances or global discovery claims are generated.
- One optional surface companion is open at a time. Materials and Exobiology retain separate targets and geometry; opening one closes the other without erasing its saved target.
- Explorer alerts are configurable, brief and deduplicated. Backfill/replay does not announce old observations. Existing HGE/mining alerts are preserved.

## Safe rollback

Close Explorer Preview and use the existing production application. Production's installer, database, layout and WebView profile were not replaced. If desired, uninstall only **FrameShift Command Explorer Preview**. Keep any preview data until acceptance is finished. Production does not need reinstalling.

Developers can switch back to `master` after preserving their feature-branch work. Preview migrations are additive and run only in the preview's own database during testing. Original journal records/checkpoints remain authoritative.

## Preservation and licensing

All established browser regressions cover Dashboard, System Search, HGE, Materials, Engineering, Ships Studio, Mining, Commodities, Market Alerts, Fleet Carrier, AI Search, Settings, profile/replay isolation and existing navigation. Additional native acceptance tests use synthetic journals, 1,000 visited systems, a 70-waypoint game route, actual Tauri IPC/SQLite and both tracker windows.

See `explorer-operations.md` for architecture, the external-source audit and estimate assumptions. No OD Explorer code, tables, assets or executable are incorporated. The derived EDCD/EDDI factual identifiers/value/distance table retains its Apache-2.0 license in `data/licenses/EDDI-Apache-2.0.md`, also bundled in the preview installer.
