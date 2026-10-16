# Ships & Builds preservation audit

Baseline inspected before implementation: local commit `0404121`, including the Commodities integration, compact Mining Console and current-ship freshness repair. The latest approved public release remains v0.6.1; private master is `6430522`. Work starts on `codex/ships-builds-studio-redesign`, retaining all local feature commits. Both attached specifications are byte-identical (SHA-256 `1D986E562174AE29FD875EBAB244BC9E4A885E6A0E3E4131467D08DD515B2FA1`).

| Existing boundary | Functions/data to preserve | Implementation direction |
| --- | --- | --- |
| ShipBuilder.tsx | Three tabs, fleet/loadouts, stored filters, drafts, all controls | Four compact views; preserve contracts with App |
| builder.ts | slotsFor, compatible, newBuild, eight presets, validateBuild, engineered, evaluate, engineeringRequirements, progressionBudget, optimizeJumpFit, importBuild | Reuse formulas and compatibility without replacement |
| defense.ts / ship-readings.ts | Bounded shield/hull estimates; separate observed live readings | Label estimates and unknowns accurately |
| slef.ts | Journal-slot mapping, SLEF export/import, unsupported assignment warnings | Reuse for recorded loadout drafts and file exchange; flag lossy engineering |
| Catalog | Hulls, modules, readable component names/sizes/types, blueprints/grades, experiment materials | Single source for all selectors and recipes |
| ShipVisual / ship-models | Lazy Three.js viewer, GLB/STL, per-hull IndexedDB, rotation/zoom/reset, 30-second photo alternation | Open unchanged viewer in a focused modal; preserve storage identifiers |
| ship-artwork / ship-photos | Offline hull-specific imagery and fallbacks | Reuse without changing original files |
| App / bridge / desktop / SQLite | Commander-filtered saved builds; local ownership; separate replay database | Preserve rows and ownership, add scoped delete and guarded updates |
| EngineeringWorkbench / Materials / Components | Existing planner, unlock tree, material details/locator, outfitting search | Context handoffs; no duplicate recipe/search systems |
| market-workspace / Mining | Existing Commodities and Mining destinations | Link to existing pages with relevant system context |
| useApp / settings | Sidebar, profile, replay, layout, provider opt-in, updater | Preserve navigation and production behavior; isolate preview identity/data |

Current gaps: no delete-build command, no dirty-draft protection, no dedicated saved library, module edits apply immediately, stored inventory lacks combined text/location/engineering filters. No EDSY/Coriolis adapter exists; none will be claimed. Transfer actions are informational only. Native testing will use synthetic journals and an isolated preview, never production journal writes or database mutation.

The four supplied images govern composition, spacing, artwork, colours and compact density. Example ship statistics, ranks, module fittings, prices, completion percentages and game actions in those images are not authoritative data.

No production merge or publication is authorized for this upgrade. Deliver a local isolated Windows preview for user review.
