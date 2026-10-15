# Dashboard console: audit and preservation

Baseline: private source commit `af21022087517b47229e644587437957cdfcf6b4` (the completed 0.4.0 release branch). Work continues on `codex/dashboard-ship-console`.

## Existing dependencies inspected before editing

| Area | Existing implementation | Upgrade boundary |
| --- | --- | --- |
| Commander/Ship | `CurrentShipBanner.tsx`, `ship-artwork.ts`, `ship-photos.ts`, `ship-models.ts`, `ship-readings.ts` | Retain identity, credits, ship/custom name, location, jump range, burst DPS and calculated shield capacity; keep original hull-specific cinematic/photo/SVG fallback chain. |
| Current System | `CommandOverview.tsx` / `CommandSystem`, `CandidateSystemName` | Keep image/facts/station-summary structure, observed services, faction disclosure, source date and Copy/navigation. Compact spacing and add explicit allegiance/security context. |
| Existing imagery | `public/art/command-orbit.png`, `public/art/station-strip.png`, ship cinematic artwork, photos, SVG hulls, engineer and material artwork, icons | All original files retained byte-for-byte. New backgrounds use a separate directory. |
| Theme | `styles.css`, `command.css`, `dashboard.css`, reusable `Panel`/`Button` | Add `console.css`, scoped to the console. Keep the shell, sidebar and specialist-page styling. Panel decorative icons are hidden from assistive technology, without removing them visually. |
| Journals/Status.json | `state.rs`, `journal.rs`, `db.rs`, `ship-readings.ts` | Extend normalized station/artwork metadata; preserve ingestion, offsets, current calculations, balances, materials and retained raw events. Status.json reconciliation remains unchanged. |
| Ship synchronization | LoadGame, Loadout, ShipyardSwap/New and existing hull identifier catalog | Keep per-ship records; retain/capture ShipType on swap so the correct image appears before the next Loadout. Unknown hulls remain neutral. |
| Docking | Existing Location/Docked/Undocked service projection | Add a scoped StationLocation observation, complete station fields, taxi/on-foot handling and departure clearing. |
| Assistant | `App.ask`, `Assistant.tsx`, existing optional AI consent/key handling | Compact dashboard handoff to the existing Assistant; no second AI subsystem and no background AI requests. |
| Layout | Zustand persisted UI store, version 4 | Version 5 keeps the four required sections and archives both original and saved layouts exactly. Retain text/navigation preferences, favorites, radii, material settings and alert opt-out. |
| Alerts | `arrival-alerts.ts`, `ArrivalAlerts.tsx`, existing consent-gated mining scans | Extend the evidence tracker/queue; reuse current mining results rather than adding parallel dashboard provider searches. |

## Preservation proof

`dashboard-console-preserved-assets.json` records all **257 original public assets**, plus **186 original reference images** from the baseline Git tree, with SHA-256 and byte lengths. This includes the existing native app icon. Generated regression screenshots are kept separately from the original reference files.

Run `node scripts/dashboard-assets.mjs` to verify the final working tree. The checker fails if any original asset has been deleted or changed. Its recording mode refuses to overwrite the baseline.

New runtime assets: `public/art/console/` contains 30 original WebP backgrounds and two small SVG alert treatments. Full artwork prompts, hashes, dimensions and intended uses are in `data/dashboard-backgrounds.json`; a contact sheet is in `docs/artwork-previews/console/background-collection.jpg`.

## State and migration

New metadata uses the existing extensible Commander companion map: `StationLocation`, `LastDockedLocation` and `DashboardArtwork`. No new database table is required. Artwork advances with a different observed system/station identity and stays stable across normal snapshots, same-system refreshes, restarts and late historical backfills.

`console_projection_version=1` reconstructs only station/artwork metadata and missing ship identity fields from retained records. It does not replay credit or inventory changes into the current state or touch saved goals, builds, plans and checkpoints. Existing recovery/transaction tests remain in place.

UI layout version 5 retains `previousDashboardLayout` and `previousSavedDashboardLayout`. Customize can export that local archive, save/load the console layout/preferences or reset to the compact console. Retired dashboard summaries retain their data/components and dedicated feature pages.

## References used for event semantics

The station field names, Docked/Location semantics and service identifiers follow [Frontier's Player Journal manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf). Existing EDSM station queries and provider consent/cache handling are reused; identity matching and expiry checks are applied before optional community details can fill missing attributes. A generic MaterialTrader or TechnologyBroker flag never identifies a subtype.
