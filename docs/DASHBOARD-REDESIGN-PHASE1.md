# Dashboard redesign: Phase 1 preview

Branch: `feature/dashboard-redesign-preview`. Based on production 0.2.7. This preview does not change the application version, merge into master, package an installer or publish a release.

## Implemented layout

- Dedicated Commander banner with journal-derived name, balance (including zero), active ship, custom ship name and current system. Existing range, fitted burst DPS and shield-capacity calculations remain authoritative; missing readings say unavailable and maximum-only range is labelled.
- Separate Current System card with a system-copy action, faction, government, primary/secondary economy, population, coordinates and compact station artwork/details. Actual station services appear only when their station identity and journal observation match. Faction influence remains available in an expandable detail.
- Compact Predicted HGE Candidates and Mining Opportunities tables retain material/commodity names, locations, distances, source/evidence, range controls, refresh and system-copy actions. Mining adds a local commodity display filter without changing automatic searches. No fictional probability, guaranteed drops, Track action or galaxy-map button is added.
- Active Missions and Materials Watchlist sit side by side where space allows, followed by a compact distance-sorted Engineers strip. Existing stock thresholds, material types, engineer progress/specialties and expandable invitation requirements remain available. Each summary links to its full feature page.
- Dashboard-scoped navy/charcoal styling, restrained orange borders, cyan accents and responsive layouts leave navigation and other pages intact.

## Main files

`src/components/Dashboard.tsx`, `CommandOverview.tsx`, `CurrentShipBanner.tsx`, `PredictedHgeCandidates.tsx`, `NearbyMiningSpots.tsx`, `CandidateSystemName.tsx`, `records.tsx`, `src/dashboard.css` and its import in `src/main.tsx` implement the presentation. `src/lib/store.ts` migrates dashboard layouts. `src-tauri/src/state.rs` and `src/lib/bridge.ts` capture station services and matching observation metadata in native journals and browser replay respectively.

The layout storage schema is version 4; the application remains 0.2.7. Existing and saved layouts retain custom order, sizes and hidden choices while the old Current System widget splits into four widgets. Hiding that old widget also hides its new parts. Optional legacy widgets remain available in Customize. Resetting the layout selects the new seven-widget default; existing users may retain optional widgets they previously displayed. Profile switching, replay storage, provider consent, search radii, alerts and updater settings are preserved.

## Data and artwork boundaries

HGE faction predictions retain the existing search logic. Pinpointed denotes an active journal HGE, not confirmed contents. Mining uses existing journal observations and Spansh reports; unknown reserve grades stay unknown. Replay does not perform external searches and its observations are explicitly marked Replay.

No artwork was downloaded or generated for this change. Ship artwork uses the project's bundled ship-ID mapping in `data/ship-media.json`, retaining its Frontier/Inara ownership and source notices rather than reclassifying these assets as MIT-licensed. The banner automatically follows the active hull and resets failed-image state on profile/ship changes. Missing photos fall back to the same hull's bundled illustration; unsupported hulls have an explicit fallback. Station artwork is the existing decorative `public/art/station-strip.png`, labelled as artwork rather than a photograph of the named station. Tight crops and incomplete cinematic artwork coverage remain visual limitations.

Station services are supported for newly observed Location/Docked records. Old cached locations without station-tagged service evidence show Services not recorded until a fresh event supplies it. Docking without a service list clears the previous list; Undocked/jumps clear stale station information. There is no historical backfill in this phase.

## Validation

- `npm run check`: TypeScript passes.
- `npm run build`: production frontend build passes.
- `npm test`: 120 tests across 30 files pass.
- `cargo test --manifest-path src-tauri/Cargo.toml`: 36 Rust tests pass.
- `npx playwright test tests/ui/command-dashboard.spec.ts tests/ui/dashboard-redesign.spec.ts tests/ui/dashboard-mining.spec.ts tests/ui/dashboard-materials.spec.ts tests/ui/display.spec.ts tests/ui/engineers.spec.ts`: 12 Edge browser flows pass.

New checks exercise independent widgets, truthful missing/zero values, station evidence, commodity filtering, profile/ship/artwork changes, clipboard controls and version-3 layout migration. Existing checks retain earlier layout migrations, stock preferences, ranges, invitation requirements and the Ships & Builds 3D import/rotation flow. Browser fixtures are simulated data, not real Commander telemetry. No updater installation is invoked.

Preview evidence:

- [1200 x 1920 portrait, full scrollable page](screenshots/dashboard-redesign-1200x1920.png)
- [1200 x 960 half-screen viewport](screenshots/dashboard-redesign-1200x960.png)
- [Expanded navigation with simulated Commander data](screenshots/dashboard-redesign-expanded-1200.png)
- [1440-wide dashboard](screenshots/dashboard-redesign-1440.png)
- [Commander banner](screenshots/dashboard-redesign-commander.png)

Full-page screenshots can be taller than the viewport; the half-screen image is a viewport capture. Additional rolling dashboard screenshots are refreshed by existing browser tests.

## Remaining for Phase 2

Review the preview on the intended physical portrait monitor and approve any spacing/art changes. Packaged Windows WebView and live-journal QA of the redesigned UI have not been performed in this phase; browser, projection and unit checks do not substitute for those checks. Expanded art coverage/crop direction and rights review for any new distributable artwork can follow approval. Missing ship computations remain unavailable; no new calculation model is introduced. The commodity display filter is per mounted widget, while search radii and layout preferences retain their existing persistence. Installer/version/release work is intentionally outside this preview.

Subsequent pre-Phase-2 artwork work adds cinematic backgrounds for all 48 bundled ship types. See [SHIP-ARTWORK.md](SHIP-ARTWORK.md) for the current storage, selection and validation details; the original Phase 1 implementation notes above describe the preceding photo-only baseline.
