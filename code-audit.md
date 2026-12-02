# FrameShift Command: code standard audit, stage 1 of 6

Date: 2026-11-30
Mode: `--audit`, whole repository, measured against `CODING_STANDARD.md` (updated version).
Base: no `CLAUDE.md` or `DEVELOPERS.md` exists. `AGENTS.md` names `2.0.0` as the development branch and `master` as
stable; `origin/HEAD` points to `master`. An audit has no diff, so the base only matters for later refactoring work,
which belongs on `2.0.0`.
Checked out: `2.0.0-ei-routes` at `51941bb` plus the uncommitted Elite Intel route work from earlier in this session.

This document is meant for discussion with the maintainer. Findings are facts from the code with a proposed fix;
whether and when to fix each one is a team decision. Nothing in the code was changed by this audit.

## How this audit is staged

The application is about 80,000 lines (TypeScript `src/` 58.6k, of which 47k production; Rust `src-tauri/src/` 21k;
plus 31k in tests, build scripts and native code). One pass cannot read that carefully, so the audit is split:

| Stage | Scope | Size (production lines) | Status |
| --- | --- | --- | --- |
| 1 | Gates, repo-wide pattern sweep, architecture, Rust/TS contract, trust boundaries (journal, database, network, secrets, archives, IPC) | cross-cutting | **this document** |
| 2 | Rust core: `state.rs`, `db.rs`, `journal.rs`, `explorer.rs`, `desktop.rs`, `snapshot_stream.rs` | about 4,500 | **done** (findings 23 to 39) |
| 3a | Rust edges: network providers, AI, `unsafe`/Windows code, Tactical HUD process, speech, overlays, command modules | about 7,000 | **done** (findings 40 to 52) |
| 3b | Rust domain: `hud_telemetry`, `mining_intel`, `hud_exobiology`, `navigation`, `operations`, `carrier`, `powerplay`, `voice_core`, notice and exobiology rule modules, plus the 3a remainder listed in its coverage | about 8,000 | **done** (findings 53 to 63) |
| 4 | TypeScript `src/lib/` (domain logic, bridge, stores, integrations) | 17,200 | **done** (findings 64 to 71; findings 4 and 10 corrected) |
| 5a | React `src/components/`: sweep of all 101 files, app shell, consent, data loading, effects | 30,300 | **done** (findings 72 to 77) |
| 5b | Per-screen read of the largest screens (`EngineeringWorkbench`, `OperationsCockpit`, `Notifications`, `MiningOperations`, `PowerplayOperations`, `HgeOperations`, `SystemSearch` body) | about 8,000 | optional: best done when each screen is next changed (see stage 5a coverage) |
| 6 | Tests, `scripts/`, `native/`, docs consistency | about 31,000 | **done** (findings 78 to 83) |

Each later stage should append its findings here, continuing the numbering, so the maintainer has one list. Stage 1
findings that are systemic (for example untyped state) are reported once here and only referenced by later stages.

### Audit status (all stages)

All six stages are complete (stage 5b is optional, see its row). The report holds **83 findings: 2 high, 44 medium
and 37 low** (finding 4 counted at its corrected severity, low). By stage:

| Stage | High | Medium | Low |
| --- | --- | --- | --- |
| 1 Cross-cutting | 0 | 14 | 8 |
| 2 Rust core | 1 | 8 | 8 |
| 3a Rust edges | 1 | 4 | 8 |
| 3b Rust domain | 0 | 6 | 5 |
| 4 TypeScript `src/lib` | 0 | 5 | 3 |
| 5a React components | 0 | 3 | 3 |
| 6 Tests, scripts, native, docs | 0 | 4 | 2 |

Recurring themes, each spanning many findings: **one concept, several implementations** (journal projection in Rust
and TypeScript, game rules on both sides, two mining models, three alert rule sets, nine write queues, ten HTTP
clients); **untyped data** (`serde_json::Value` and `Record<string, any>` through the core, strings for closed sets);
**gates not enforced** (formatting, Clippy, linting, Playwright, all absent from CI); and **unbounded growth** of the
live projection. The code at the trust boundaries is generally careful, and the newer modules already follow the
standard; they are the templates for the rest.

### Maintainer decisions (2026-11-30)

These settle the open questions the findings raised. Where a finding proposed alternatives, the decision below wins.

| # | Topic | Decision | Findings it unblocks |
| --- | --- | --- | --- |
| D1 | Coding standard | `CODING_STANDARD.md` as on `2.0.0` is the baseline; `AGENTS.md` governs branch and release workflow. Correct the references to files that do not exist (`CLAUDE.md`, `DEVELOPERS.md`). Untrusted input must be validated at runtime; Zod is optional, not required. The ESLint gate takes effect once ESLint is configured. | 6, 9 |
| D2 | New dependencies | Approved: `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks` (linting); `ts-rs` (Rust-to-TypeScript types, the single generator, no `specta`); `tracing` (Rust logging). | 2, 9, 29 (and step 4 of the order) |
| D3 | Mining model | `operations.mining_intel` is the authority for shared mining facts: scans, trip production, sales. `operations.mining` owns only the separately controlled Operations session (pause, auto-start, session counters). The cargo snapshot owns current inventory. | 57 |
| D4 | Alert rules | Rust owns gameplay alert rules: when an alert fires, severity, cooldown, deduplication and eligible delivery channels. TypeScript only displays alerts and handles user interaction. | 54, 69 |
| D5 | Settings | Durable desktop preferences live in SQLite. Credentials stay in the OS keyring; temporary UI state stays in memory. Migrate existing `localStorage` preferences once, preserve Preview/stable and commander scope, and let existing SQLite values win over migrated ones. | 66 (and 3) |
| D6 | Smoke scripts | Keep all 47 for now. `native-smoke.mjs` is the routine packaged-app check; feature scripts run when their area changes; upgrade scripts run for release acceptance. Retire a script only once its unique checks are covered elsewhere. | 79 |
| D7 | Screenshots | Preserve Git history (no rewrite without a separate team decision). Keep current documentation images and test baselines. New test captures go to CI artifacts, milestone evidence to private releases. Remove obsolete screenshots in a normal commit. | 78 |

## Coverage (stage 1)

- **Gates run:** `tsc --noEmit`, `tsc` with the standard's extra strict flags, `tsc` with unused checks, Prettier
  check, Vitest, `cargo fmt --check`, `cargo clippy --all-targets --features desktop`, `cargo test --features desktop`,
  `npm audit`.
- **Gates not run:** ESLint (not configured), `cargo deny` / `cargo audit` (not installed), Playwright UI suite
  (needs Microsoft Edge, not installed). The Windows-only modules (`speech_windows.rs`, `speech_local.rs`,
  `navigation_hotkeys.rs`) were not compiled on this Linux machine, so Clippy did not see them.
- **Read in full:** `journal.rs` production code; `db.rs` persistence (`persist_projection`, `index_explorer`,
  `save_state_and_prefs`, preferences); `voice_library.rs` download and unpack; `desktop.rs` preference, Explorer
  workspace and Canonn commands; `powerplay_desktop.rs` activity query; Rust and TypeScript `Commander` types.
- **Sampled:** every production `unwrap`/`expect` site in Rust (63), async commands that lock and await (11), all
  `JSON.parse` sites (14), all swallowing `.catch` sites (about 20), secret storage (`ai.rs`,
  `powerplay_intelligence_desktop.rs`), HTTP client construction (5 sites), `bridge.ts` `command()`.
- **Not reached:** the bodies of the large domain functions (`state.rs` `apply`, `hud_telemetry.rs`,
  `mining_intel.rs`), almost all of `src/lib/` and `src/components/`, tests, scripts, native code. Those are stages
  2 to 6.

## Gates

| Gate | Result |
| --- | --- |
| `tsc --noEmit` (current config) | pass |
| `tsc` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` (required by the standard) | **909 errors** (TS2532 303, TS18048 259, TS2375 156); worst files `elite-intel.test.ts` 121, `exobiology-intelligence.test.ts` 56, `SystemSearch.tsx` 26 |
| `tsc` + `verbatimModuleSyntax` | pass (0 errors) |
| `tsc` + `noUnusedLocals` + `noUnusedParameters` | 34 unused imports/locals |
| ESLint with `typescript-eslint` (required by the standard) | **not configured** |
| Prettier check on `src/` | **23 files** not formatted |
| Vitest | pass, 93 files, 812 tests |
| `cargo fmt --check` | **381 diffs in 33 files** |
| `cargo clippy -- -D warnings` | **fails**: 30 distinct warnings (19 lib, 11 more in tests) |
| `cargo test --features desktop` | pass, 187 tests, 2 ignored (both justified: a live provider check and a local benchmark) |
| `cargo deny` / `cargo audit` | not installed |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit` (dev) | 2 moderate, in `@vitest/mocker` |
| CI (`.github/workflows/linux-build.yml`) | runs `npm test`, `cargo test` and the Tauri build (which type-checks); does **not** run fmt, Clippy, Prettier or a linter |

## What the code base is

A Tauri 2 desktop companion for Elite Dangerous. Rust reads the game's journal and companion files, keeps a
projection of each commander's state in SQLite, talks to external providers (Spansh, EDSM, Canonn, EliteHub,
OpenAI), and publishes a snapshot to a React/TypeScript front end. Overlays and a Tactical HUD run as extra windows.

**Layering as it stands.** One flat Rust crate of about 50 modules. A consistent split already exists: pure domain
modules (`navigation`, `operations`, `carrier`, `powerplay`) apply journal events to state, and `*_desktop` /
overlay modules hold the Tauri commands that lock, save and publish (`navigation.rs` / `navigation_desktop.rs`).
The front end has domain logic in `src/lib/`, screens in `src/components/`, one IPC entry point (`command()` in
`src/lib/bridge.ts`), and zustand stores (`src/lib/store.ts`).

**Strengths worth keeping.** These are done well, and refactoring should not lose them:

- Journal ingestion (`journal.rs`) opens files read-only, sets malformed lines aside as diagnostics, caps line length
  at 8 MiB, and detects rewritten files by hashing a prefix.
- Secrets live in the OS keyring (`ai.rs:4`, `powerplay_intelligence_desktop.rs:12`); the front end only learns
  whether a key is set.
- SQL is parameterised everywhere checked, including the dynamic Powerplay query (`powerplay_desktop.rs:69`).
- Voice pack extraction (`voice_library.rs:205`) writes only files named in a bundled manifest, checks size and
  SHA-256, never overwrites (`create_new`), restricts redirects to known HTTPS hosts, and has a symlink-escape test.
- Async commands that use the database lock take it in a scoped block and release it before `.await`
  (`desktop.rs:363-383`).
- Wide test coverage: 812 TypeScript and 187 Rust tests, all passing.
- Almost no lint suppressions (`eslint-disable` and `@ts-ignore`: 0; Rust: 3 `cfg_attr(..., allow(...))`, see
  finding 52, which corrects the stage 1 count of zero), no `enum`, no `innerHTML`, no `TODO`/`FIXME`.

## Top fixes

The five changes that would reduce the most risk for the effort (updated after stage 3a):

1. **Stop sending local file paths to OpenAI** (finding 40, `high`, small fix): AI tool data carries `evidence`
   records whose `source_id` is the full journal path, which includes the Windows user name.
2. **Keep companion-file data through a history rebuild** (finding 23, `high`): when an older journal file is
   imported, data from `Market.json`, `ShipLocker.json`, `NavRoute.json` and similar files is dropped and not re-read
   until the game rewrites the file. Start with a regression test.
3. **Turn the existing tools into enforced gates** (finding 9): run `cargo fmt`, Prettier and Clippy once, fix
   the 30 Clippy warnings, and add fmt, Clippy and Prettier checks to CI. This is cheap and stops the drift.
4. **Stop silent failures at the two places they hide** (findings 28 and 4): snapshot publishing in Rust drops
   lock, serialisation and emit errors, and the Explorer workspace store has no error state at all.
5. **Separate backend-owned keys from front-end preferences** (findings 3 and 26): `set_preference` currently lets
   the UI overwrite data-upgrade version markers and provider back-off timers.

Close behind: **measure two likely performance costs** before deciding on fixes: the always-growing projection
(findings 12 and 24) and the notification overlay scanning every process on each window event (finding 41). The
standard document's own gaps (finding 6) should still be fixed first, as part of housekeeping, so reviews measure
against rules the project actually adopts.

## Findings

Ordered by severity. No `high` finding (confirmed bug, data loss, security hole or likely breakage) was found in the
code reached in this stage. Each finding names the stage where the detailed work belongs.

### Medium

1. `src-tauri/src/state.rs:33` and `src/lib/types.ts:2,11`: **The core data model is untyped on both sides.** Most
   `Commander` fields are `serde_json::Value` or `BTreeMap<String, Value>` in Rust (`system`, `cargo`, `ships`,
   `materials`, `missions`, `companion`, and others), and `JournalRecord` is `Record<string, any>` in TypeScript,
   referenced 330 times in 61 files. Every field read is a string lookup the compiler cannot check, so a renamed or
   misspelt journal field fails silently as `null`/`undefined` at runtime. The standard asks for typed values after
   the boundary ("Prefer typed values over untyped bags") and no `any`. Fix, in stages: introduce typed structs for
   one projection at a time (cargo, ships, missions), starting with those the most screens read; in TypeScript,
   change `JournalRecord` to `Record<string, unknown>` per module as each gets typed. Labels: `design`, `robustness`,
   `contract`. Stages 2 to 5.
   **Status: started** (step 4e, one projection per commit). Pattern: a Rust struct with the journal's field names,
   exported through ts-rs and used for `Commander.<field>` in `types.ts`; stored data loads through
   `state::lenient`, which drops (and logs) a stored record that no longer matches rather than failing the whole
   state. Each slice is checked against the previous commit with `journal_state_trace` (final state of a real
   journal import), `state_round_trip` (a state saved by the old version loads and saves back unchanged) and
   `journal_field_trace` (the field after every event that changes it). Done: **cargo** (`Cargo`, `CargoItem`; 2,114
   changes across a 39,000-event real journal identical, the final import state and a reloaded old state identical;
   readers in `state.rs`, `hud_telemetry.rs`, `operations.ts`, `markets.ts`). **ships** (`ships.rs`: `Ship`,
   `ShipModule`, `Engineering`, `Modifier`, `FuelCapacity`; each keeps undeclared journal fields in a flattened `other`
   map so records passed on to the planner, SLEF export and AI tools keep everything; stored ships load through
   `state::lenient_map`, one ship at a time; `invalidate_engineered_readings` moved onto `Ship`). Checked: 961 ship
   changes, the final import state and a reloaded old state identical except that `"Modules": null` (7,564
   stored-ship snapshots) is now left out, which every reader already treated as absent. Typing caught three
   undeclared front-end reads (`StationName`, `AmmoInClip`, `AmmoInHopper`), now declared. **missions**
   (`missions.rs`: `Mission` with undeclared fields kept in `other`, so the mission page's text search still sees
   them; `MissionStatus` enum for the five statuses; the snapshot merge still overlays the row on the recorded
   mission). Checked on the real journal (identical) and on a synthetic journal covering courier, delivery,
   passenger, massacre and deadline-free missions, both snapshot paths, redirects, cargo depots, completion,
   failure, abandonment and progress events for unknown missions: identical except that a `MissionAccepted` whose
   `MissionID` is text (the game always writes a number) is now ignored with a log warning instead of stored.
   **materials** (`state::Material`, an app-owned record typed in full: name, display name, category, count,
   evidence). Checked on the real journal (131 changes, identical) and a synthetic journal covering changes before a
   snapshot, the 300/250/200/150/100 caps, discards below zero, unknown materials, trades, engineer crafts,
   synthesis, Tech Broker unlocks, mission material rewards, an empty name, odd case, a fractional count and a
   reset snapshot: identical. The type exposed a dead `row.Count` fallback in `engineer-planner.ts` (Rust only ever
   writes `count`), now removed. **engineers** (`state::Engineer` with `EngineerAccess` for the five Frontier
   access states; the rank-only merge still keeps the last reported access). Checked on the real journal (54
   changes, identical) and a synthetic journal covering the list and single-engineer forms, rank-only updates,
   Acquainted, Barred, a record without an ID and an unknown future state: identical, except that an access state
   the game does not have today loads as `Unknown` (the project's convention for closed sets) instead of keeping its
   text. `accessStatus` now returns the typed state. **system** (`current_system.rs`: `CurrentSystem` with the
   system's identity, docked state, population, allegiance, economy, security and factions typed, the docked
   station as flattened `StationFields`, and every other Location/FSDJump field kept in `other`; `Faction`,
   `FactionRef` (which also reads the plain-name form of journals before 3.3), `FactionStateRow`, `LandingPads`).
   The station routines are typed assignments now (observe replaces the station fields, leave clears them, the
   rebuild merge copies the observed ones); `STATION_FIELDS` is gone. A record whose identity fields have odd types
   keeps those fields untyped and the rest typed. Checked: 520 system changes on the real journal, a synthetic
   journal (Docked before any Location, legacy records without an address, LoadGame and Undocked with no system,
   carrier jumps while docked, embark/disembark, malformed coordinates), the final import and a reloaded old state:
   identical except that explicit nulls the station routines used to leave (`Docked` after LoadGame,
   `StationAllegiance`, `StationState`, `DistFromStarLS`, `LandingPads` copied from events without them) are now
   left out; every reader already treated them as missing.

   Group 2 (after step 5), profile and inventory: `ranks` (`Ranks` with one `RankTable` per Rank, Progress and
   Promotion event), `reputation` (`Reputation`), `backpack` (`Inventory`, `InventoryItem`; the ship locker in
   `companion` uses the same shape when `companion` is typed) and `stored_modules` (`StoredModule`), in
   `profile.rs` and `inventory.rs`. Backpack changes now edit typed stacks. Checked on the real journal (106 rank,
   53 reputation, 177 backpack and 96 stored-module changes) and a synthetic journal (changes before any snapshot,
   unknown resource types, over-removal, mission-owned stacks, empty and zero-count rows, Resupply, an empty
   StoredModules): identical. On the front end, `commanderRank` (engineers.ts) replaces two string-indexed rank
   lookups, and fallbacks for fields StoredModules never contains (`Item`, `Engineering`, `Name_Localised_Station`,
   an experimental effect) are gone, with the Ships Studio fixture corrected to the journal's shape.

   Group 2, signals and hotspots (`signals.rs`): `signals` and `pending_signals` (`Signal`), `signal_scan`
   (`NavBeaconScan`), `signal_flight` (`SignalFlight`) and `hotspots` (`Hotspot`). The location match is one typed
   function, `same_location` (by address when both sides have one, otherwise by a non-empty system name), with a
   unit test. Checked on the real journal (2,612 signal, 649 pending-signal, 32 beacon, 370 supercruise and 27
   hotspot changes) and a synthetic journal (discoveries before Location for this and another address, named
   stations and carriers refreshed, discoveries with no address, negative and huge `TimeRemaining`, beacon scans,
   supercruise in and out of the current system and without an address, ring hotspots with `$` types and without an
   address, docked Location and CarrierJump clearing, LoadGame): identical. On the front end the signal helpers take
   only the fields they read (`SignalNaming`), and tests build complete evidence with `journalEvidence`
   (src/test/arrival-fixtures.ts); one test case that fed evidence without `observed_at`, which Rust never writes,
   was removed.

   Group 2, known systems: `known_systems` holds `KnownSystem` (name, coordinates as `[f64; 3]`, evidence; in
   `current_system.rs`, built by `KnownSystem::from_arrival`). The save builds a large map's rows only when the map
   may have changed (`map_entries`, serialising typed entries), and the snapshot stream's per-map step is generic
   (`changed`). Checked on the real journal (304 changes) and synthetic journals (integer and float positions, short
   or text positions, empty or missing names, CarrierJump): identical; the save and stream equivalence tests pass and
   the live-update benchmark is unchanged (19, 35 and 73 ms per event on the month, 10x and 30x saves). Typing found
   two bugs, both fixed with a behaviour change: Market Utilities and manual route plans read `StarPos` (and
   `SystemAddress`) from known systems, which only ever held `coords`, so the Market Utilities list always said
   "Coordinates unknown" and hand-entered waypoints never got coordinates. Both read `coords` now (test added for
   the plan); a manual waypoint's address stays empty, as known systems do not record one.

   Group 2, surface bodies: `surface_bodies` holds `SurfaceBody` (`surface_body.rs`, with `Proportion`,
   `BodyComposition`, `BodyRing`, `BodySignal`, `BodyGenus`), still shared per body. Both writers (the import's Scan
   and SAASignalsFound, the Explorer's merge) now set fields one by one through `field` and `set`, so a partial scan
   still never erases a fact and a value of the wrong type is ignored instead of stored. The rebuild merge is
   `SurfaceBody::fill_missing`; the HUD counts biological signals with `biological_signals`. The exobiology rule
   engine stays on JSON (its rules name journal fields and the front end runs the same rules on the same JSON), so
   `opportunity` serialises the current system's bodies for it. The save now serialises only bodies that changed
   (`map_keys`, `map_entry`). Checked on the real journal (1,852 body changes, 3,120 HUD exobiology views, 541
   prediction opportunities), a synthetic journal (stars with belts, belt clusters, signals before the scan, partial
   rescans, mapping, organic scans by body ID, ring signals, null and wrongly typed values, unnamed and unaddressed
   bodies, scans of another system before jumping there), the synthetic exobiology scenarios, the reference-data
   trace (all predictions) and a reload of an older saved state: identical, except that the synthetic journal's
   wrongly typed `SurfaceGravity: "heavy"` and explicit nulls are no longer stored. The live-update benchmark is
   unchanged (20, 35 and 68 ms per event) and a full snapshot is faster (456 ms against 667 ms on the 30x save).
   Follow-up: the import writes lowercase copies (`landable`, `surface_gravity`, `volcanism`, `materials`, `rings`,
   `reserve_level`) of the Explorer's journal-named fields, and the front end reads both spellings; settle on one.

   Group 2, companion container: `companion` is a `Companion` struct (`companion.rs`) with one named field per
   record (Status, SurfaceSession, StationLocation, LastDockedLocation, NearbySettlement, DashboardArtwork, Market,
   Outfitting, Shipyard, ModuleInfo, the carrier records, ShipLocker, Statistics, Powerplay, Squadron, SystemSurvey,
   the material records, CargoCosts, and NavRoute, which is only removed), and `keyed` for the
   `EngineerContribution:` and `EngineerCraft:` records. It serialises exactly as the map did. The name lists in
   `db.rs` became field copies (`Companion::keep_file_snapshots` replaces `COMPANION_SNAPSHOTS`), and events that
   store a record under their own name go through `Companion::latest_mut`. The records are still JSON inside
   (`Record<string, any>` in TypeScript); they are typed one at a time next. Checked on the real journal (4,984
   record changes), five synthetic journals (one written for this, reaching every record except
   MaterialCollections), the rebuild from history on the real and synthetic journals, and a reload of an older saved
   state: identical. The full UI suite passes (263 tests).

   Group 2, companion records (type pass 1): every record in `companion` is typed: `Status` (flags, pips, fuel,
   position, on-foot readings and the `frameshift_*` fields), `StationLocation` (also LastDockedLocation),
   `Market` with `MarketItem`, `Statistics` (the sections the screens read), `PowerplayPledge`, `Squadron`,
   `SystemSurvey`, `MaterialsSnapshot`, `MaterialPickup`, `CargoCost`, `DashboardArtwork` (with `rotate`, replacing
   field names built at run time), `SurfaceSession`, the ship locker as `Inventory`, and `Snapshot` for the records
   nothing reads field by field (Outfitting, Shipyard, ModuleInfo, the carrier records, NearbySettlement). Each keeps
   undeclared journal fields in `other`. Still JSON: the engineer records in `keyed` and the legacy `NavRoute` copy,
   which is only removed. The HUD's site position, the Explorer's sample positions, mining quotes and the companion
   reconciliation read typed fields. Checked on the real journal (4,984 record changes), five synthetic journals,
   the rebuild from history, a reload of an older saved state, and the real companion files (Status, Market,
   ShipLocker, Outfitting, Shipyard, ModulesInfo round-trip through their types, `real_companion_files_round_trip`):
   identical, except that a merged Powerplay pledge leaves out `Rank` and `Merits` when unknown instead of writing
   null. On the front end, `pledgedPower` reads `Power` (the backend stores a defection's new Power there), and the
   engineer-contribution lookup narrows keys with a type guard. A unit test and a UI spec that built a defection
   without `Power`, a shape the backend never stores, now build the stored shape.

   Group 2, Explorer (type pass 2): `explorer` is typed (`explorer_records.rs`): `ExplorerSystem`, `Organic` with
   `SamplePosition`, `Sale` with `SoldOrganic` and `DiscoveredSystem`, `Observation` with `Collection` (recent
   observations, the history records and the `explorer_history` command), and the route as
   `Option<NavigationRoute>` with `RouteStop`. The maps load leniently like the other projections, and record ids and
   names default to empty so records from older saves still load. The prediction candidate attached to an
   observation stays JSON (the rule engine's output). HUD hydration keeps its ledger ids: they are digests of each
   record's JSON as a `Value`, which the typed records reproduce. Fixed along the way: an empty route was stored as
   `{"Route": null}`, because reconciling it indexed a null value mutably; it is now null, and old saves read it as
   none. Checked on the real journal (9,244 explorer changes, 3,120 HUD exobiology views, 541 prediction
   opportunities, every one of 3,504 history observations read back by `explorer_history`), six synthetic journals
   (one written for this: full and partial sampling with Status positions, analyses without a log, all three sale
   kinds, death, route plotting, re-plotting, clearing, older and malformed routes), the synthetic exobiology
   scenarios, the reference-data trace, the rebuild from history and a reload of an older save: identical apart
   from the route quirk and a malformed text StarPos no longer stored. The live-update benchmark is unchanged.

   Group 2, duplicate body fields (type pass 3): surface bodies keep only the journal-named Landable,
   SurfaceGravity, Volcanism, Materials, Rings and ReserveLevel. The import writes those (the Explorer already did),
   and a stored row from an older version folds its lowercase copies in as it loads (`SurfaceBody::from_stored`,
   with a test). On the real journal the copies were identical on all 1,406 bodies. About 20 front-end readers moved
   to the journal names. Found along the way: the mining console's journal rows read `planet_class` and
   `arrival_distance`, which stored bodies never had, so body type and arrival distance always showed as unknown;
   they read PlanetClass and DistanceFromArrivalLS now (test added). Two UI fixtures that built bodies with the old
   spellings (and one with BodyName/SystemAddress) now build the stored shape.

   Group 2, feature states (type pass 4): the carrier (`Fleet`, `Carrier`, `CarrierStats` kept in the event's shape
   because navigation reads it as one, `CrewService`, `CarrierJump`, `CarrierJumpLog`, `CarrierSighting`),
   operations (`operation_records.rs`: `OperationFields` for the journal fields an operations event keeps, read
   field by field; `HullReading`, `ShieldReading`, `OperationWarning`, `CollectorLaunch`, `SessionSummary`),
   navigation (`NavigationTelemetry` with its readings, `NavigationLogEntry`, `NavigationNotice`), a mission's
   `last_progress` (a `Snapshot`) and station economies (`StationEconomy`). The front end uses the generated types
   instead of its hand-written carrier type and the JSON members of its operations and navigation types. Checked
   on the real journal and four synthetic journals (one written for this: carrier stats, crew services, docking,
   fuel, jump request, cancel, mismatched and matching completion, squadron carriers; FSD target, boosts in and out
   of range, FSD damage and repairs; every scan stage of a target, shield, hull and fighter damage, interdiction,
   bounty, prospecting, collectors, death; mission progress; station economies), the rebuild from history and a
   reload of an older save: identical except that readings and jump fields without a value are left out instead
   of null, and navigation telemetry before the first event is empty instead of null.

   Finding 1 is complete: the stored state is typed throughout. Deliberately JSON: journal fields a record does not
   declare (`other`), the engineer records in `companion.keyed`, statistics sections and carrier space usage
   (open-ended maps of numbers), the exobiology prediction candidates (the rule engine works on JSON), and legacy
   read-only inputs (`explorer.legacy_history`, `companion.nav_route`).
   The TypeScript side followed in the ESLint batches: `JournalRecord` (`Record<string, any>`) no longer exists.
   Records still read field by field from an outside source (EDSM and Canonn rows, SLEF files, the engineer records
   above) are `SourceRow` (`Record<string, unknown>`) and each field is checked where it is read.

2. `src/lib/bridge.ts:278-282` and `src/lib/types.ts`: **The Rust/TypeScript contract is hand-mirrored and not
   validated.** The TypeScript `Commander`, `Snapshot` and per-feature types are written by hand to match Rust, and
   `command<T>()` returns `invoke<T>()` with `T` taken on trust. The 74 Tauri commands are called by string name with
   untyped argument objects. Drift between the two sides (a renamed Rust field, a changed command signature) shows
   up only at runtime. The standard requires one source of truth for shared types and validation at the front-end
   API boundary. Fix: generate TS types from the Rust structs (`ts-rs` or `specta`, both small and maintained; a new
   dependency needs team approval per the standard), and add a typed command map so `command('name', args)` checks
   both name and arguments. Runtime validation of the snapshot can follow once types are generated. Labels:
   `contract`, `api`, `design`. Stages 2 and 4.
   **Status: started** (step 4a, decision D2). `ts-rs` 12 generates TypeScript into `src/lib/generated/` (set in
   `.cargo/config.toml`) when the Rust tests run; `npm run types` regenerates it, and CI fails if the committed copy
   is stale. Generated so far, replacing the hand-written copies: `ProviderResult`, `Evidence`, `OperationAlert`,
   `Alert`, `Severity` and the new `AlertCategory` enum. Optional Rust fields are `optional = nullable`; `u64` values
   that travel as JSON numbers are typed `number`. Generated files are excluded from Prettier and ESLint (never
   edited by hand). More types follow in 4b to 4e.
   Later: the provider results the front end reads (Spansh rows, Canonn bodies, EDSM route systems, diagnostics) have
   Rust or generated types, `command` takes `Record<string, unknown>` arguments and `NearbySearch` is generated. Not
   done: the typed command map (name to argument and result types).

3. `src-tauri/src/desktop.rs:254-263`: **`set_preference` lets the front end write backend-owned keys.** It accepts
   any key up to 100 characters. The same `preferences` table holds keys only the backend should write:
   `*_projection_version` (decide whether data upgrades run; 13 keys), `powerplay_elitehub_retry_after`,
   `exobiology_canonn_retry_after`, `route_edsm_last_request`, `market_last_request` (provider rate limiting), and
   `companion:{id}:{file}` hashes (`journal.rs`, companion reconciliation). A front-end bug writing one of these
   could skip or repeat a data upgrade, or bypass a provider back-off. Fix: give `set_preference` an allow-list of
   front-end keys (or a `ui:` prefix), and refuse the rest. Labels: `security`, `robustness`, `api`. Stage 2.
    **Status: resolved** (step 2). `db::is_backend_preference` names the backend-only keys (`*_projection_version`,
    `*_retry_after`, `*_last_request`, `*_failures`, `*_epoch`, `companion:*`, `journal_directory`,
    `selected_commander`) and `set_preference` refuses them. A refusal list was chosen over an allow-list because the
    front end builds many keys at run time; no front-end code writes any of the refused keys. Tested.

4. `src/lib/explorer-workspace.ts:73-82`, `src/components/ExplorerOperations.tsx:104`,
   `src/components/explorer/ExplorerNotifications.tsx:40`: **Explorer workspace saves and loads fail silently.**
   *Corrected in stage 4; severity lowered from medium to low.* Stage 1 counted about 20 `.catch(() => {})` sites as
   swallowed saves, led by Powerplay preferences. Reading the stores showed that most use a sound pattern:
   `.catch(() => {})` only clears the *previous* write's failure so the save chain keeps going, and a following
   `.catch` records the current failure in an `error` field that the screen shows. This is true of Powerplay
   preferences (`use-powerplay-intelligence.ts:44-57`, shown at `PowerplaySettings.tsx:51`), the market, Powerplay
   and notification workspaces, and voice settings. The one store without this is the Explorer workspace:
   `explorer-workspace.ts` has no error state, and its callers discard both save and load failures, so scroll
   positions, filters and plans can fail to persist with no message. The fire-and-forget voice calls
   (`OperationsRuntime.tsx:42,56`, `NavigationRuntime.tsx:119`) are reasonable but carry no `// WHY:`. Fix: give
   the Explorer workspace the same `error` field and display; add `// WHY:` comments to the intentional
   fire-and-forget calls. The chain idiom itself is finding 10. Labels: `error-handling`. Stages 4 and 5.
    **Status: resolved** (step 2). `ExplorerOperations` already shows save and load errors (lines 84-91); the two
    remaining silent calls (the unmount-time scroll save, the background notification runtime's load) and the three
    fire-and-forget voice calls now carry `// WHY:` comments.

5. `src-tauri/src/db.rs:8` (with 50 `Result<_, String>` signatures): **Errors are plain strings everywhere.** The crate
   alias `Result<T> = Result<T, String>` is the de facto convention, used by every module and command. It works
   (messages are user-facing and consistent) but loses the error's kind: callers cannot distinguish "not found" from
   "database failed" except by text, and the front end shows `String(e)`. Elite Intel had to infer "refusal versus
   failure" from the JavaScript type of the rejection (`route-voice.ts`, this session). The standard asks for typed
   errors with stable codes across the boundary. Only `spansh_gate.rs:48` has a typed error. Fix (large, staged):
   define one serialisable error type `{ code, message }` for commands, migrate per module, and map codes to messages
   in one place on the front end. Labels: `error-handling`, `contract`, `consistency`. Stages 2 to 4.
   **Status: resolved in principle, classification ongoing** (step 4c, codes agreed 2026-12-01). Every Tauri command
   returns `error::AppError { code, message }` with `ErrorCode` (`invalid_input`, `not_found`, `consent_required`,
   `replay_active`, `state_changed`, `throttled`, `unavailable`, `refused`, `cancelled`, `storage`, `internal`), both
   generated for TypeScript. Messages are unchanged; a module's plain string becomes `internal` until classified
   (`.code(ErrorCode::..)` from `error::Classify`). Classified so far: `navigation_action` and the planner command
   (route-rule rejections are `refused`), and the five provider lookups with their shared checks (`consent_required`,
   `replay_active`, `throttled`, `state_changed`, `unavailable`). In TypeScript, `command()` turns the rejection into
   `CommandError` (`src/lib/command-error.ts`), whose text is the message, so the ~100 `String(e)`/`errorText(e)`
   sites show the same words; an unknown code reads as `internal`, and a compile-time check fails if Rust adds a code.
   Elite Intel's route refusal now checks `code === 'refused'` instead of the error being a string; the WebSocket
   protocol to Elite Intel is unchanged (still `track_refused`), so Elite Intel needs no change. Other commands are
   classified as their modules are worked on.

6. `CODING_STANDARD.md:4,92,242,285,321`: **The standard refers to files and tools the project does not have, and
   one rule contradicts the codebase.** It defers to `CLAUDE.md` (lines 4, 198, 202, 321, 335; absent, `AGENTS.md`
   holds those rules) and `DEVELOPERS.md` (line 321; absent). It requires ESLint with `typescript-eslint` (line 242;
   not installed) and a runtime schema library such as Zod (line 92; not a dependency). Its test-layout rule ("Rust unit tests in a `#[cfg(test)] mod tests` beside the
   code ... do not mix conventions") conflicts with the project, which uses both: 24 files with inline test modules
   and 5 `*_tests.rs` files (`navigation_tests.rs`, `voice_tests.rs`, and others). Per the standard's own Documentation
   section, a stale name is worse than none. Fix: point it at `AGENTS.md`, decide whether ESLint and a schema library
   are wanted (both are new dependencies needing approval), and state the chosen Rust test layout. Labels: `docs`,
   `convention`. Now, before refactoring starts.
   **Status: resolved** (refactoring step 1, per D1 and D2). `AGENTS.md` replaces `CLAUDE.md`/`DEVELOPERS.md`;
   runtime validation required, schema library optional; ESLint gate with a shrinking per-module exclusion list;
   `ts-rs` and `tracing` named; the Rust test layout now documents both inline modules and sibling `*_tests.rs`.

7. `src-tauri/src/state.rs:253` and others: **Very long functions.** 80 of 468 Rust functions exceed the ~40-line
   guideline, 25 exceed 100 lines, and none carries the `// WHY:` the standard requires for a long cohesive function.
   The largest are journal event dispatchers: `state.rs:253 apply` (584 lines), `navigation.rs:575 apply` (355),
   `explorer.rs:150 apply` (327), `operations.rs:253 apply` (314), `voice_core.rs:322 scripts` (302),
   `hud_telemetry.rs:1539 notification_rule` (299) and `:1207 apply_event` (285). In TypeScript, 211 of 693 top-level
   functions exceed 40 lines and 27 exceed 300, mostly screen components: `SystemSearch.tsx:163` (1,244 lines),
   `Commodities.tsx:66` (795), `PowerplayOperations.tsx:49` (713), `HgeOperations.tsx:55` (702), `Settings.tsx:107`
   (582). These are also among the most-changed files (`desktop.rs` 31 changes in 12 months, `App.tsx` 29,
   `Settings.tsx` 24, `state.rs` 16). Fix: split dispatchers into one handler per event family behind the existing
   `match`; split screens into child components and hooks by responsibility. Do this only alongside other work on the
   same file, not as a standalone rewrite. Labels: `readability`, `design`. Stages 2, 3 and 5.

8. `src-tauri/src/journal.rs:219-305`: **Companion-file reconciliation does too much in one function and drops
   failures silently.** `reconcile_companions_with_status` reads nine files, retries a torn `Status.json` read with
   `thread::sleep`, applies five different staleness rules, hashes, applies events and saves, in about 90 dense lines.
   An unreadable or unparsable file, or an unparsable timestamp, is skipped with `let ... else { continue }` and no
   diagnostic, so a commander whose `Market.json` never updates has no clue why. One retry loop has a good comment;
   the other skips have none. Fix: split into read-and-parse, is-stale, and apply steps; record a diagnostic for
   files that fail repeatedly; mark the intended skips `// WHY:`. Labels: `error-handling`, `readability`. Stage 2.
    **Status: partly resolved** (step 2). The intended skips carry `// WHY:` comments. Splitting the function into
    read, staleness and apply steps moves to step 6 (size).

9. Tooling: **The standard's gates are not enforced.** rustfmt disagrees with 33 files (381 hunks), Prettier with
   23, Clippy reports 30 warnings (examples: 5 "field assignment outside of initializer", 4 "too many arguments", 2
   "very complex type", "items after a test module" at `db.rs:51`), there is no linter, and CI runs none of these.
   The current state is close to clean, so this is the cheapest point to lock it in. Fix: one formatting-only commit
   per language (kept separate so it does not hide other changes), fix the Clippy list, then add `cargo fmt --check`,
   `cargo clippy -D warnings` and `prettier --check` to CI. Decide separately whether to adopt ESLint and the stricter
   `tsc` flags (909 errors, see Gates); if adopted, enable them per folder. Labels: `tooling`. Now.
   **Status: in progress.** Step 1b done: `cargo fmt` applied (33 files) and Prettier applied to source code (63
   files). Prettier scope is set in `.prettierignore`: `src/`, `tests/` (not `tests/fixtures`), `scripts/` and root
   config; excluded are `src-tauri` (rustfmt), data and fixtures (kept byte-for-byte), `docs/` and all Markdown (not
   gated yet). `npm run format` / `npm run format:check` added. Step 1c done: 29 of 30 Clippy warnings fixed (16 by
   `cargo clippy --fix`, the rest by hand: struct initialisers, `?`, `contains_key`, type aliases `GameWindow` and
   `HudChannel`, and parameter structs `hud_telemetry::Poll` and `hud_notifications::Origin`); the last one went with
   the dead `NoticeGate` (finding 84). Clippy is clean with `--features desktop` and `--features preview`; with
   `--no-default-features` it reports 15 dead-code warnings for HUD and snapshot code only the desktop build uses
   (see finding 85), so the CI Clippy gate runs with the desktop features enabled.
   Step 1d done: ESLint added (`eslint` 10, `typescript-eslint` 8 `recommendedTypeChecked`, `eslint-plugin-react-hooks`
   7 `recommended`) with `npm run lint` over `src/`. 184 of 303 files did not pass (2,018 problems, about 1,660 of
   them `no-unsafe-*` flowing from `any`, see findings 1 and 2) and are listed in `eslint-pending.js`, which only
   shrinks. New workflow `.github/workflows/checks.yml` runs on every push and pull request: Prettier, `tsc`, ESLint,
   Vitest, rustfmt, Clippy `--all-features -D warnings`, and Rust tests `--all-features`. The pending list was worked
   off in six batches (below) and deleted: every file under `src/` now passes.
   **Status: resolved**, apart from what is tracked elsewhere: `tests/` and `scripts/` are not linted yet, the
   stricter `tsc` flags are not adopted, Playwright is still outside CI (finding 73), and there is no dependency
   audit gate (finding 86).
   Measured for `tests/` and `scripts/` (group 2): `tsconfig.json` includes only `src`, so the Playwright specs are
   not type-checked either. Type-checking `tests/` gives 164 errors (85 are `.mjs` fixtures without declarations,
   27 unresolved imports); the recommended lint rules give 238 problems (196 explicit `any`, 33 unused variables), 197
   in `tests/` and 41 in `scripts/`. Bringing both under the gates is its own step.
   Done (group 2): `npm run check` also type-checks `tests/` (`tests/tsconfig.json`: Node and Vite types, `allowJs` so
   the `.mjs` fixtures are read with their JSDoc types, `/src` and `/tests` dev-server paths). Fixture snapshots are
   typed `Snapshot`; the page globals the fixtures install are declared in `tests/globals.d.ts`; 48 specs install the
   fake backend through `tests/fixture-bridge.ts`; page code builds records with the typed helpers from
   `src/test/arrival-fixtures.ts` (imported in the page from the dev server). Typing found one stale fixture: the
   notification specs wrote `reserve_level` and `rings` on bodies, which the app no longer reads (now `ReserveLevel`
   and `Rings`). `npm run lint` covers `src`, `tests` and `scripts` (type-aware rules for the specs, the recommended
   rules for `.mjs` fixtures and smoke scripts); 35 files that do not pass yet are on a new `eslint-pending.js`
   (425 problems, mostly other `window as any` page globals), which only shrinks.
   Done (group 2, tests and scripts): the second pending list is cleared and `eslint-pending.js` is deleted, so
   `npm run lint` covers `src`, `tests` and `scripts` with no exceptions. The other page globals (`__routeQa`,
   `__systemFixture`, `__vaultFixture`, `__biologyFixture`, `__voiceFixture` and the single-spec hooks) are declared
   in `tests/globals.d.ts`, with the recorded searches typed `NearbySearch` and `VaultSearch`; every `window as any`
   and `any` parameter is gone. Saved UI settings and surface targets are read through `tests/ui/saved-state.ts`;
   specs import the store and modules by literal path, so the imports are typed; the fake Elite Intel server's
   messages carry a JSDoc type. `invoke` is declared as a function property, which is how the specs save and wrap it.
   The bridge passes the snapshot through an `unknown` variable (`// WHY:` TS2589). In the smoke scripts only dead
   code was removed (unused imports, helpers copied from other scripts and never called, superseded journal copies:
   the journal-unchanged checks are still there); `require` is allowed in the one CommonJS script. The smoke scripts
   need the Windows build and were syntax-checked, not run.
   ESLint pending list, batch 1 (cleanup after the type work): 84 files left the list (180 to 96). 25 already passed
   once the state was typed; 59 more were fixed: promise handling at event boundaries (`void` at the handler,
   mocks returning `Promise.resolve` instead of needless `async`), `act` used synchronously or with a returned
   promise where pending work must settle, typed mocks and test JSON round trips, explicit `as unknown` on Vitest
   asymmetric matchers (they are typed `any`), arrow-function methods where a projection's methods are destructured,
   and React Hooks: state reset on a changed value adjusted during render (React's documented pattern) instead of in
   an effect, "latest value" refs written in a layout effect, narrow effects reading current values through
   `useEffectEvent`, a lazy `useState(() => Date.now())` in `useNow`, and `useNow` where render read the clock. The
   catalog's `blueprints` and `engineeringModules` are typed (`Blueprint`, `BlueprintGrade`, `EngineeringModule`).
   `no-unused-vars` allows dropping a field with a rest pattern (`ignoreRestSiblings`). Left: 1,071 problems in 96
   files, almost all `no-unsafe-*` from `JournalRecord` (`Record<string, any>`, 271 uses) and from
   `ProviderResult.data`, which community data reaches the front end as; retiring both is the next step.
   Batch 2, Explorer and exobiology: 21 files left the list (96 to 75), and every Explorer and exobiology file now
   passes. Observations carry a typed exobiology candidate (`ExobiologyCandidate`), and the Canonn provider builds its
   data from typed `CommunityExobiology` / `CommunityBody` (same JSON), read on the front end through one
   `communityBodies` helper with a `WHY` on the single cast. The Explorer index, screens and the TypeScript rule engine
   take typed bodies (`IndexedBody`, `IndexedSystem`, and `BodyFacts` for any body the rules read, including
   community-only ones); the History view maps its three record kinds to one row type. Tests build fixtures through
   `observation()` and the typed prediction-case fixture (`src/test/prediction-cases.ts`). Hooks: the Explorer index is
   read from `explorerIndex`'s own per-revision cache instead of a hand-picked `useMemo`, and the narrow effects
   (observation notifications, community sightings, scroll restore) read current values through `useEffectEvent`.
   Dead fallbacks removed: `BodyArt` read a body `name` that bodies never have. Left: 897 problems in 75 files;
   `JournalRecord` has 164 uses left.
   Batch 3, Mining: 9 files left the list (75 to 67). Spansh rows have one front-end type, `SpanshRow` in
   `src/lib/spansh.ts`, read through `spanshResults` / `spanshRows` with a `WHY` on the single cast; `name` and
   `distance` are required because the backend rejects a response without them. `NearbySearch` is generated from Rust
   (defaulted fields optional). Mining rows, `reportedHotspots` and the mining screens use them. Hooks: the search
   context reset is adjusted during render, the discovery request is applied through `useEffectEvent`, `filters` is
   memoised from the stored view and the empty favourites list is shared, so the row memo depends on whole values.
   Dead code removed: `localMiningBodies` (only its test used it). `mining-spots.test.tsx` stays pending until
   `queuedSpansh` takes a `NearbySearch` (system search batch). Left: 713 problems in 67 files; `JournalRecord` has
   146 uses left.
   Batch 4, system search and Spansh: 26 files left the list (67 to 41). `SpanshRow` covers bodies, stations and
   systems (factions, markets, pads); `queuedSpansh` and `command` take typed arguments (`NearbySearch`,
   `Record<string, unknown>`), and the queue rejects with an Error (a reason given as text is wrapped). Readers of
   several sources (system intelligence, EDSM station services, the docked screen) take `SourceRow`
   (`src/lib/source-row.ts`) and check each field with `record` / `rows` / `text` / `scalar`; `bodyIntel` now
   normalises rings and materials to `{ name, type }` instead of passing raw rows to the screens. The EDSM route
   lookup is built from typed `RouteSystems` (same JSON). `StationLocation` declares the Docked/Location station
   fields the screens read (allegiance, economies, pads, distance, body, state); the real journal imports to the same
   state as before (values identical apart from run-time stamps), and `currentStation` returns it typed with its
   name. Hooks: resets on a scope, context or selection change are adjusted during render; requests from other screens
   are applied by effect events, with any component state following the request during render; the HGE Finder's
   armed voice search lives in the voice-request store (dropped when the page closes); System Search's session is
   memoised (the compiler can now keep its manual memo) and its looked-up details are applied by an effect event that
   checks the selection is still current. `useNow` takes an interval; report-expiry labels use one minute. Left: 342
   problems in 41 files; `JournalRecord` has 85 uses left.
   Batch 5, ships and builds: 18 files left the list (41 to 23). The bundled catalogue is typed from its data:
   bulkheads, stock fits, experimental effects and modifiers have exact types, and a module declares the stats it
   always carries as numbers or text, with the rest under an `unknown` index; code using an optional stat now checks
   it (the shield mass curve, burst fire rate). SLEF import checks every field through `source-row` with the same
   errors as before; recorded loadouts use the generated `Ship` / `ShipModule` / `Engineering` types; the stored
   EngineerCraft/EngineerContribution events are `SourceRow`s read with checks. Hooks: requests from the build
   planner carry their own id and time (set when made), so the Engineers screen follows them during render; resets
   on saved values and grade limits are adjusted during render; the build planner's handed-over draft and tab switch
   are effect events; the 3D viewer narrows meshes with a type guard (`instanceof` alone gives `Mesh<any>`). Left:
   189 problems in 23 files; `JournalRecord` has 54 uses left.
   Batch 6, the rest (Powerplay, navigation, notifications, settings, app shell): the last 23 files passed, so
   `eslint-pending.js` is deleted and ESLint covers all of `src/` with no exceptions. `JournalRecord` is gone: every
   former use has a generated type, `SourceRow` (records read field by field from an outside source), or a precise
   local type. `diagnostics` returns a typed `Diagnostics` built in Rust (same JSON). Elite Intel tests read sent
   messages through a `field(...)` path helper instead of `any`. Hooks: the materials page derives `ready` from the
   scope it loaded (one state instead of a flag plus a ref); Powerplay memos depend on whole values taken from props
   (the compiler can keep them); the notification card follows the manager's revision during render and the game
   overlay presents through an effect event; `noticeIcon`'s components render through `createElement` with a note
   that they are module-level icons. Left: none. Still outside the lint: `tests/` and `scripts/` (finding 9).

10. `src/lib/navigation-action.ts:11`, `src/lib/voice.ts:35`, `src/lib/tactical-hud/store.ts:34`,
    `src/lib/explorer-workspace.ts:73`, `src/lib/use-route-knowledge.ts:11`: **The same "serialise writes" mechanism is
    hand-rolled at least nine times** (stage 1 counted five; stage 4 also found it in `use-powerplay-intelligence.ts:19,46`,
    `market-workspace.ts:68`, `powerplay-workspace.ts:78`, `notifications.ts:42`), each as module-level mutable state (`let queue`, `let writes`, or a `Map`), which the
    standard lists as an anti-pattern. 18 module-level `let` variables exist in all. `navigation-action.ts` was added
    in this session and repeats the pattern. Nine occurrences is well past the standard's rule of three. Fix: one small
    `serialQueue()` helper that returns a queue object (owned by the caller, not the module), with its tests, and
    migrate the sites. Labels: `duplication`, `design`. Stage 4.
    **Status: resolved** (step 3f). `src/lib/serial-queue.ts` (`serialQueue()`: `run(key, task)` and `pending()`, with a
    test) replaces all nine hand-rolled queues. Migrating it found two places that awaited the old queue variable to
    wait for pending saves (`voiceAction`, the HUD's start/test/restart); they now wait inside the queue.

11. `src/components/ArrivalAlerts.tsx`, `SystemSearch.tsx` and 4 more (React Query) versus `App.tsx`,
    `Commodities.tsx`, `MaterialDetails.tsx`, `Settings.tsx` and at least 8 more (`useEffect` + `command`):
    **Backend data is loaded in two different ways.** React Query manages provider lookups in 6 files; at least 12
    components load data in ad hoc `useEffect` + `useState`, and several features keep their own zustand workspace
    store. The standard asks for one server-state mechanism, and for effects to cancel stale requests. Ad hoc effects
    are where races between overlapping requests appear. Fix: decide which mechanism is the standard one (React Query
    is already a dependency), document it, and move effect-based loads to it as those screens are touched. Labels:
    `consistency`, `concurrency`. Stages 4 and 5.
    **Status: decided, moving as screens are touched** (step 3f). TanStack React Query is the one mechanism for loading
    backend data (written into `CODING_STANDARD.md`); consent reads already moved (finding 72). The remaining
    `useEffect` + `command` loaders move when their screen is worked on, alongside the ESLint rollout.

12. `src-tauri/src/db.rs:15-32`: **Every state save rewrites the whole projection.** `persist_projection` serialises
    all commanders, including full exploration history, into one JSON row on each save, and companion reconciliation
    saves on most `Status.json` changes (several per minute in flight). The comment shows the cost is known and was
    reduced by encoding once. Cost grows with history size. `unverified`: the ignored benchmark at `db.rs:104`
    (`FRAMESHIFT_BENCH_STATE`) can measure this against a large real save. If it is significant, persist live-changing
    parts (status, cargo) separately from history. Labels: `performance`. Stage 2.
    **Status: measured, light fix done** (step 5, phase B). On a database file at 30 times a month's save, one save
    took about 380 ms: serialising the projection about 105 ms, writing the `projection` row about 170 ms, and writing
    every commander's JSON a second time into `commander_profiles` about 150 ms. Nothing read `commander_profiles`
    (only a test), so the second write is gone and migration 5 drops the table; `persist_projection` now serialises
    the state once with `serde_json::to_string`. Saving is about 20% of the remaining per-event cost, so per-part
    saving (store each commander field, and large maps per entry, and write only what changed) was left for after
    phase C (maintainer choice), to be revisited if saves still matter.
    **Status: done** (step 5, full phase B after C). Migration 6 adds `projection_parts`: one row per commander field,
    and one per entry of the five large maps; the `projection` row keeps the top-level fields marked `"format": 2`.
    A save compares against its own copy of the last saved state (`Database::saved`, cheap because the large maps are
    shared, and separate from `state` so a change made to `state` in place is still saved): small fields are written
    when their JSON differs from the last save's, large maps still the same allocation are skipped, and in a changed
    map only changed, new or removed entries are written (surface bodies still shared with the last save are not even
    compared). An old single-row projection loads as before and the first save writes it in parts. Tested: a credits
    change writes one row, one changed body writes a handful, an in-place change is saved; over the real journal, a
    reopened database (after import, and after a late-file rebuild) has exactly the state it was closed with, and an
    old-format database converted to 1,941 parts reloads unchanged. Per live event (import + publish): real month
    20 ms, 10x 35 ms, 30x 72 ms (from 137 ms, 1.16 s and 3.55 s before step 5).

13. `src-tauri/src/providers.rs:301,364`, `ai.rs:84`, `route_knowledge.rs:49`, `voice_library.rs:292`,
    `markets.rs:86`, `exobiology_provider.rs:64`, `powerplay_provider.rs:202`, `navigation_desktop.rs:155,295`: **HTTP
    clients are built in ten places** (stage 1 counted five; corrected in stage 3a) with different timeouts (18, 20,
    25, 45, 600 seconds) and user-agent strings ("FrameShiftCommand/0.1 (read-only desktop companion)",
    "FrameShiftCommand/0.5 ...", "FrameShiftCommand (read-only route lookup)"), and the versions are stale. Fix: one client constructor taking a timeout, with the app version from
    `CARGO_PKG_VERSION`; keep `voice_library`'s redirect policy as its own option. Labels: `duplication`,
    `consistency`. Stage 3.
    **Status: resolved** (step 3a). `src-tauri/src/http.rs::client(purpose, timeout)` sets the user agent
    `FrameShiftCommand/<app version> (read-only <purpose>)` and the timeout; each caller keeps its own redirect policy
    and connect timeout, which differ on purpose. All nine production clients use it (one test client is separate).
    The OpenAI client now also sends a user agent.

14. `src-tauri/src/powerplay_desktop.rs:50-63` vs `:69`: **The activity filter is implemented twice**, once in Rust
    for simulated data and once in SQL for live data. A filter change made in one place leaves simulated and live
    results different. Fix: run simulated data through the same SQL (an in-memory table), or test both paths against
    one shared table of cases. Labels: `duplication`, `consistency`. Stage 3.
    **Status: resolved** (step 3c). `start_demo` now loads the replay fixture through `Database::ingest`, the same
    import as real journals, so the replay database builds the same indexes; the Rust copy of the filter is deleted and
    both modes use the one SQL filter. (The fixture has no Powerplay events, so the deleted copy only ever filtered an
    empty list.) Tested: the fixture imports cleanly.

15. Rust bundled-data readers: `exobiology_intelligence.rs:15-17,52`, `providers.rs:207-219`, `markets.rs:34-35`,
    `exobiology_context.rs:14-20`: **Bundled JSON is parsed into `Value` and read with bare `unwrap()`.** A bad edit to
    `data/*.json` panics at first use, with no message saying which file or field. Fix: deserialise each file into a
    typed struct (so `serde` names the failing field), and add one test per file that parses it, so a bad edit fails
    in CI instead of at runtime. Labels: `robustness`, `design`. Stage 3.
    **Status: partly resolved** (step 3d). Every bundled JSON file loads through `src-tauri/src/reference_data.rs`:
    parsed once, a broken file names itself in the panic, and `every_bundled_file_parses` fails CI on a bad edit.
    Typed structs per file (so field errors are named too) stay with step 4.
    **Status: done** (step 4e). `reference_data.rs` parses each file into a typed struct holding the fields Rust
    reads (the front end reads the same files and may use more): `Catalog` and `CatalogModule`, `Commodity`,
    `ExobiologyReference`, `ExobiologyRules` with `SpeciesRule`/`Range`/`Composition`, `ExobiologyContext` with
    `ContextRule`, `GalacticRegionMap`, `HgeRule`, and `MiningReference`. A mismatch panics naming the file and the
    serde error (field, line, column), and `every_bundled_file_parses` fails CI. The two exobiology rule files refuse
    unknown fields, because the front end evaluates the same rules and a condition only one engine understood would
    make them disagree. No bare `unwrap()` on bundled data remains in the readers (exobiology conditions, context,
    intelligence and HUD, explorer notices, markets, providers, mining, AI tools). Ship definitions in the catalog
    stay JSON: the AI tool passes them on and the planner owns their shape. Checked with `reference_data_trace`
    (ignored): exobiology predictions for every body of a 39,000-event real journal import, with each input field
    removed in turn, plus regions, species values, market and Spansh queries for every commodity, mineral, HGE
    material and catalog module, and AI catalog searches; identical before and after apart from retrieval times.
    New finding 87 (the AI catalog search keeps pre-engineered modules) was kept as is.

### Low

16. 63 production `unwrap()`/`expect()` sites in Rust. The ones read are guarded just above, so they will not panic
    today, but they lean on an invariant the next edit can break and carry no message: `markets.rs:45,55-57`
    (relies on `validate`), `state.rs:291,741,760`, `voice_core.rs:379,384` (`value.is_some()` in the match guard).
    `lock().unwrap()` appears 13 times in `speech_local.rs`, `voice_library.rs` and `voice_library_desktop.rs`, which
    turns one panicked thread into a cascade. Fix: `if let` / `let ... else` where guarded; `map_err` on locks like
    the rest of the code base (`desktop.rs:250`). Labels: `robustness`. Stages 2 and 3.
    **Status: mostly resolved** (step 2). Voice library locks go through `Manager::library()`, which recovers from a
    poisoned lock (documented); the guarded `unwrap()`s in `markets.rs`, `voice_core.rs` and `state.rs` are rewritten
    so they no longer depend on the guard. Left: 7 `lock().unwrap()` in `speech_local.rs` (Windows voice engine, which
    may be replaced; see the voice note in the Linux parity section).

17. `src/lib/elite-intel.ts` (3), `src/lib/updates.ts` (2), `src/lib/ships-studio.ts`,
    `src/components/VoiceSettings.tsx`: **7 catch blocks contain only a comment.** The comments explain the intent,
    so these are probably deliberate, but they are not in the standard's `// WHY:` form. Fix: reword as `// WHY:`;
    confirm each one really is safe to ignore. Labels: `error-handling`, `convention`. Stage 4.
    **Status: resolved** (step 2). The comment-only catch blocks use `// WHY:`, with the terse ones reworded; one more
    (non-JSON Elite Intel messages) was documented.

18. 34 unused imports and locals (`tsc --noUnusedLocals`), for example `App.tsx:25,40,43`,
    `OperationsCockpit.tsx:8-10,34`, `Commodities.tsx:3,200`. The `Galaxy` component (`src/components/Galaxy.tsx:15`) is
    imported by `App.tsx` but never rendered anywhere, so it looks dead (`unverified`: confirm no planned use). Eight
    per-feature `src-tauri/tauri.*-preview.conf.json` files remain although `AGENTS.md` says all Preview builds use the
    combined `tauri.preview.conf.json` (`unverified`: check whether `scripts/` still needs them). Fix: delete; enable
    `noUnusedLocals`/`noUnusedParameters` in `tsconfig.json` to keep it that way. Labels: `dead-code`, `tooling`.
    Stages 5 and 6.
    **Status: resolved** (step 1). Unused imports and locals removed; `noUnusedLocals` and `noUnusedParameters` are on
    in `tsconfig.json`. The `Galaxy` component (unmounted since `14ec3ab`) is deleted; `Galaxy.tsx` keeps `Source`,
    `Hge` and `Mining`. The eight per-feature `tauri.*-preview.conf.json` files are deleted; the five smoke scripts that
    read a version from them now read `tauri.preview.conf.json`.

19. `src-tauri/src/lib.rs`: 21 modules are `pub mod` and most structs have `pub` fields. In a single binary crate
    nothing outside uses them, and the standard says default to private / `pub(crate)`. Low effort, mechanical. Fix:
    narrow visibility module by module. Labels: `convention`. Stages 2 and 3.
    **Status: done** (group 1 after step 5). Only `db` and `journal` stay `pub mod` (the `audit_import` example uses
    them); the other 31 modules are private. That exposed 7 items that looked used only because they were public:
    `ErrorCode::Cancelled` (never produced; removed, with the front end's list), two exobiology helpers only tests
    used (now test-only), the Kokoro `speaker` and `cache_key` (compiled only on Windows, where the engine runs, and in
    tests), and `SpeciesRule.name` (kept so the strict rule check accepts it, with a `// WHY:`). Fields stay `pub`:
    inside private modules they are crate-visible only, which is what the standard asks for.

20. TypeScript casts and non-null assertions: about 125 `as Type` casts and about 173 non-null `!` in production code
    (counted by pattern, so approximate), none with the `// WHY:` the standard requires. Many are on `JournalRecord`
    data and will disappear with finding 1. Fix: handle as part of finding 1 rather than separately. Labels:
    `robustness`. Stages 4 and 5.
    **Status: mostly resolved.** The casts that came from `JournalRecord` went with it (ESLint batches 2 to 6), and
    each new cast at a boundary carries a `// WHY:`. Not done: a recount of the remaining casts and `!` assertions.
    **Recount (group 2)**, with the TypeScript parser rather than by pattern (production code under `src/`, tests
    and generated types excluded): 185 `as` casts (6 with a `// WHY:`) and 200 non-null `!`, so the original estimate
    was low. Most were one of a few shapes: a value checked against a list and then cast, a `!` on a value checked
    earlier (often in another closure), a check-then-cast of stored data, and `Object.fromEntries`/`Object.keys`
    typing.
    **Batch 1, `src/lib`: done.** Of its 237 sites, about 218 were removed and 18 now carry a `// WHY:`. New helpers in `closed-sets.ts`: `isOneOf` (a
    membership check that narrows, used for stored settings and chosen values), `fromKeys` and `keysOf` (each holds
    its one documented cast); `source-row.ts` gained `isRecord`, and local "is this an object" casts use `record()`.
    `!` went by narrowing once into a local (arrival alerts, defense, the Elite Intel tool handlers now receive the
    dependency they were dispatched for, the build plan loop, Powerplay support links), by returning early, or by a
    clear error where a lookup cannot fail (`slotsFor`, canvas 2D contexts). The preview backend returns `unknown`
    instead of claiming every `T`; the one cast is at its caller in `bridge.ts`, like `invoke<T>`. Casts that remain
    carry a `// WHY:`: check-then-cast boundary readers that validate every field (builds, planner, routes, surface
    targets, personal sources), the stored store state, snapshot patches, and bundled JSON typed on import. Each
    bundled-data cast now points at a check: `catalog.test.ts` (new: module stats and engineering blueprints against
    the `Module` and `EngineeringModule` types, which gained `damagedist`), the extended curated-source and personal
    recipe tests, or the desktop app's strict start-up parse (`reference_data`). Two small fixes along the way:
    the Elite Intel answer cache no longer looks an entry up again after it may have been evicted, and a saved Ships
    Studio session keeps only its known fields. Left: `voice-library.ts` (one cast, with the voice-engine work).
    Batch 2 is the components: 142 sites without a `// WHY:` (2 in `VoiceLibrary.tsx`, left with the voice work),
    mostly select values (38 casts) and `!` after checks in render code.
    **Batch 2, components: done.** All 140 sites outside `VoiceLibrary.tsx` are gone; none needed a `// WHY:`. A
    `<select>` now checks its value against the same list its options are rendered from (`isOneOf`), so the options
    and the accepted values cannot drift apart; lists that were written twice (notification settings, text size and
    navigation layout in the store) are exported once and used for both. CSS custom properties in inline styles are
    declared once on React's `CSSProperties` (`src/css-custom-properties.d.ts`) instead of casting each style. Focus
    restoration checks `instanceof HTMLElement` instead of casting `document.activeElement`. `!` went by narrowing
    into locals or props (the sample card receives its sample, the navigation alert its checked kind and settings),
    `flatMap` instead of filter-then-assert, and early returns where a lookup cannot fail.
    **Status: resolved.** Production code under `src/` has no `!` and every remaining cast carries a `// WHY:` (24
    sites: boundary readers, bundled data, the bridge, `fromKeys`/`keysOf`), apart from 3 casts in the voice library
    (`voice-library.ts`, `VoiceLibrary.tsx`), left with the voice-engine work. ESLint now refuses `!` in `src/`
    (`@typescript-eslint/no-non-null-assertion`); the tests may still use it.
    Earlier: casts went as each projection was typed (cargo: the `as number` casts and
    `JournalRecord` row annotations in `operations.ts` and `markets.ts`; ships: the `Modules`, `MaxJumpRange` and
    `CargoCapacity` casts in `ship-readings.ts`, `markets.ts`, `operations.ts` and `console-details.ts`).

21. Comment convention: the codebase explains intent in ordinary comments; only one `// WHY:` comment exists
    (`navigation-import.ts`, added this session). The standard's `// WHY:` form is not yet the house style. Fix: adopt
    it for new and touched code only; do not rewrite existing comments wholesale. Labels: `convention`. Ongoing.

22. Dev-only advisory: 2 moderate `npm audit` findings in `@vitest/mocker` (test tooling, not shipped). Fix: update
    Vitest when convenient. No Rust advisory tool is installed (`cargo audit` / `cargo deny`); adding one to CI is
    part of finding 9. Labels: `tooling`, `security`. Now.
    **Status: resolved** (step 1, with finding 86). Vitest 4.1.11 to 4.1.12; `npm audit` reports 0 vulnerabilities.
    A Rust advisory check (`cargo audit`/`cargo deny`) is still not configured.

## Suggested refactoring order

For the maintainer discussion; each step is independently shippable:

1. **Housekeeping (small, safe):** findings 6, 9, 18, 22, 34, 38, 39, 47, 48, 49, 52, 61, 62, 63, 71, 75, 76, 77, 78,
   79, 81, 82, 83. Formatting commits, Clippy fixes, CI gates,
   dead code, standard document corrections.
2. **Correctness at boundaries (small to medium):** findings 40, 23, 3, 4, 8, 16, 17, 28, 29, 37, 42, 51, 68, 70,
   72, 73, 80. The AI path
   leak, the replay data loss, `unsafe` documentation and the COM drop order,
   user-visible save errors, protected backend keys, companion-file diagnostics, a logging baseline.
3. **Consistency (medium):** findings 10, 11, 13, 14, 15, 25, 26, 27, 31, 32, 33, 35, 43, 46, 54, 56, 57, 58, 60, 64,
   65, 66, 67, 69. One write queue, one
   data-loading mechanism, one HTTP client and one cached-lookup path, one replay helper, a real migration runner,
   one identifier convention.
4. **Contract and types (large, staged per module):** findings 1, 2, 5, 20, 30, 36, 44, 45, 55, 59, 74. Generated TS types, typed command
   map, typed errors, typed projections, enums for closed sets.
5. **Performance (measure first):** findings 12, 24, 41, 50 and 53. Benchmark, then separate archives from live state.
6. **Size (ongoing):** finding 7, done opportunistically when a large function or screen is being changed anyway.

Stages 2 to 6 of this audit will add findings inside each area, and may move items between these steps.

---

## Stage 2: Rust core

Date: 2026-11-30. Branch `2.0.0-house-keeping` at `9de320b` (includes the Elite Intel route work), clean tree.

### Coverage (stage 2)

- **Read in full (production code):** `state.rs` (lines 1-868), `db.rs` (1-50, 326-814; the test module at 51-326
  was skimmed), `journal.rs` (all), `explorer.rs` (all), `desktop.rs` (all), `snapshot_stream.rs` (all).
- **Followed into other modules where the core depends on them:** `navigation::seed`, `operations::seed_controls`,
  `hud_exobiology::needs_hydration` / `hydrate`, the start of `tactical_hud_desktop::observe`, `ai::ask` (signature
  only).
- **Gates for these files:** no new runs; stage 1 results apply. rustfmt disagrees with all six files (`state.rs` 59
  hunks, `db.rs` 56, `desktop.rs` 30, `journal.rs` 20, `snapshot_stream.rs` 10, `explorer.rs` 1), and Clippy flags 6 of
  its 30 warnings here (collapsible `if`s in `state.rs` and `db.rs`, "items after a test module" in `db.rs`). Both
  are covered by finding 9.
- **Not checked:** behaviour under a real large save. Findings 24 and 25 need the existing benchmark (`db.rs:104`) run
  against one.

### Strengths in the core

Worth keeping through any refactor:

- `Database::ingest` (`db.rs:676`) writes events, diagnostics, the checkpoint, the projection and the Explorer index
  in **one transaction**, so a crash never leaves them out of step.
- Opening runs `PRAGMA quick_check` and refuses to touch an unhealthy database (`db.rs:358-361`); backups never
  overwrite (`db.rs:805`).
- The watcher uses a **bounded** channel (128) and falls back to a full rescan on overflow (`desktop.rs:109-113,
  174`), which is exactly what the standard asks for.
- Provider commands re-check consent and replay mode **after** each `.await` before caching (`desktop.rs:487, 543,
  576`), so revoking consent mid-request is honoured.
- `snapshot_stream.rs` sends only differences to the front end, with tests proving a large unchanged history is not
  resent.
- Domain comments explain the game's quirks well (for example `state.rs:185-187` on material caps,
  `explorer.rs:203` on route arrivals).

### High

23. `src-tauri/src/db.rs:701-735`, with `journal.rs:287-290` and `state.rs:821-825`: **Importing an older journal file
    drops companion-file data, and it is not re-read.** When `ingest` sees a file older than the newest one stored, it
    rebuilds every commander from `GalaxyState::default()` by replaying `journal_events`, carrying over only
    navigation (`navigation::seed`), operations settings (`operations::seed_controls`) and console artwork. Data that
    came from companion files is not in `journal_events`: `Market.json` with its `Items`, `Outfitting.json`,
    `Shipyard.json`, `ShipLocker.json`, `NavRoute.json` and `Status`. Their journal markers carry no item lists, and
    `state.rs:822` stores `Market` only when `Items` is present. Reconciliation then skips each file whose content
    hash still matches the `companion:{id}:{file}` preference (`journal.rs:289`), so the data stays missing until the
    game rewrites that file. `Status.json` recovers within seconds while playing; a ship locker, market or plotted
    route can stay blank across restarts. Trigger: any older journal arriving after newer ones (copying in old
    journals, a restored backup, a Proton clock quirk). This was traced in the code, not reproduced. Fix: write the
    regression test first (ingest new file, reconcile a `Market.json`, ingest an older file, assert the market is
    still there), then either clear the `companion:` hashes for rebuilt commanders so the next reconcile re-reads the
    files, or carry companion entries over the rebuild the way `DashboardArtwork` already is (`db.rs:727-733`).
    Labels: `logic`, `robustness`, `data-loss`.
    **Status: resolved** (step 2). Reproduced first: `journal::tests::companion_data_survives_a_late_older_journal_rebuild`
    failed on the market assertion. Fix: `db::keep_companion_snapshots` carries the companion-file snapshots (`Status`,
    `Market`, `Outfitting`, `Shipyard`, `ModuleInfo`, `ShipLocker`, `NavRoute`, plus `cargo`, `backpack` and the
    plotted route) across the rebuild, next to the existing `DashboardArtwork` carry-over. Late history only adds older
    events, so the previous snapshot is still current. The test covers market, ship locker, cargo and route, and fails
    with the fix disabled.

### Medium

24. `src-tauri/src/state.rs:377,593,700,722,806`, `explorer.rs:449,467-470`, `snapshot_stream.rs:1`,
    `desktop.rs:39-45`: **The live projection only ever grows, and every update pays for all of it.** Never pruned:
    `known_systems` (each system with coordinates), `missions` (finished missions remain with a status),
    `surface_bodies`, `hotspots`, `companion["SystemSurvey"]`, `EngineerContribution:*` companion keys, and
    `explorer.history`, which keeps one observation per relevant event (every jump, scan and sale), plus
    `explorer.sales`. `snapshot_stream.rs:1` states this is deliberate ("Persisted journal/history state is never
    pruned"). The cost lands on every live update: `ingest` clones the whole `GalaxyState` per batch (`db.rs:689`),
    `persist_projection` rewrites it all (finding 12), and each publish converts the whole state to JSON
    (`desktop.rs:43`) and walks it to diff (`snapshot_stream.rs:15`). Explorer history is also stored a second time
    in `explorer_records` (`db.rs:34-50`). `unverified` in magnitude: the authors' benchmark `db.rs:104` measures
    exactly clone, snapshot, diff and ingest times and should be run on a long-time explorer's save. If the numbers
    are significant, keep archives (`explorer.history`, `sales`, `known_systems`, finished missions) in their SQLite
    tables (`explorer_records` already exists) and load them on demand, leaving the live projection small. Finding 12
    belongs with this. Labels: `performance`, `design`.
    **Status: measured, phase A done** (step 5). Benchmark (`db.rs` `explorer_scan_latency_profile`, release build)
    on a real save (about a month of play, 39,000 events) and on synthetic saves with 10 and 30 times its explorer
    history and surface bodies. Per live journal event (import + snapshot + diff):

    | Save | Before | After phase A |
    | --- | --- | --- |
    | real month (9 MB) | 137 ms | 86 ms |
    | 10x (49 MB) | 1.16 s | 0.64 s |
    | 30x (144 MB) | 3.55 s | 1.87 s |

    Phase A (maintainer choice): `explorer.history` left the live state. Observations are written straight to
    `explorer_records` by the save (`ExplorerState::new_history`, drained by `db::index_explorer`); the "already
    applied" check uses a compact in-memory digest set (`ExplorerState::seen`, 16 bytes per event, rebuilt from the
    table at load, never saved or sent); `last_death` replaces the screens' search of the history; saves that still
    carry `history` in the projection are moved into the table once when opened (tested, including the last
    death); the Explorer History view reads `explorer_history` when it opens; the exobiology hydration reads death
    times from the table. Checked against the previous commit on the real journal (import and late-file rebuild),
    the combined synthetic journal, and an old database opened by the new code: `explorer_records` identical row
    for row, state identical apart from `history`. Still linear: phase B (save only changed parts, finding 12) and
    phase C (no whole-state clone, snapshot and diff per event) are next.

    **Phase C done** (step 5). The large maps (`surface_bodies`, `known_systems`, `explorer.systems`, `organics`,
    `sales`) are held in `shared::Shared<T>` (copy on write over `Arc`, serialised exactly like `T`; surface bodies
    are shared per body as well). Cloning the state now only shares them, and `SnapshotStream::publish` takes the
    typed state: unchanged maps are recognised by allocation and moved over from the previous snapshot without
    serialising or comparing, and surface bodies are compared body by body. The cache holds the previous maps
    themselves, so a reused address can never pass a changed map as unchanged. Proven against the old full-JSON path:
    identical frames after every event of a synthetic journal (`shared_publishing_sends_the_same_frames_as_full_comparison`)
    and after every 25 events of the 39,000-event real journal (1,567 frames), with the receiving side's rebuilt state
    equal to the full snapshot each time; the serialised state is unchanged. Per live event (import + publish):

    | Save | Original | After A | After C |
    | --- | --- | --- | --- |
    | real month | 137 ms | 86 ms | 18 ms |
    | 10x | 1.16 s | 0.64 s | 77 ms |
    | 30x | 3.55 s | 1.87 s | 254 ms |

    What remains grows with the save: the import's save serialises and writes the whole projection (about 220 ms at
    30x). Saving only the changed parts (finding 12) would remove most of it.

25. `src-tauri/src/db.rs:398-664` and `:706-723`: **The "replay stored events" routine is copied 13 times.** Each of
    the 12 `upgrade_*_projection` functions repeats the same steps: check a version preference, `SELECT` filtered
    events, `apply` each into a fresh `GalaxyState`, copy chosen fields back, save with the new version. The
    late-history branch of `ingest` is a 13th copy. Three upgrades (`operations` at 440, `explorer` at 480, `credit`
    at 604) replay the entire event table, so a database several versions old replays its full history at least
    three times, one after another, during `setup` before the window is ready. The per-upgrade comments explaining
    what each one may and may not touch are good and should be kept. Fix: one `replay(filter) -> Result<GalaxyState>`
    helper; when several upgrades are pending, run one full replay and let each upgrade copy its fields from it.
    Labels: `duplication`, `performance`.
    **Status: resolved** (step 3c). `db::replay(connection, Events, start, each)` is the one replay loop: `Events`
    is all events, named events, or named events plus a name prefix; `each` runs per event (Powerplay indexing). All
    12 upgrades and the late-history branch of `ingest` use it, with their event lists and comments unchanged.
    Tested. Not done: running one shared replay when several upgrades are pending; that is a performance change for
    step 5, to be measured first.

26. `src-tauri/src/db.rs:362-366`, `src-tauri/migrations/`: **There is no real migration runner.** All three SQL files
    run on every start and rely on `CREATE ... IF NOT EXISTS`, which only works for adding tables and indexes; the
    first `ALTER TABLE` will need something else. `schema_version` is written (by `001_initial.sql` and
    `002_explorer.sql`, not by `002_powerplay.sql`) but never read, and two files share the number `002`. Alongside
    it, the 13 `*_projection_version` preferences form a second, parallel versioning scheme, stored in the table the
    front end can write (finding 3). The standard: schema changes go through versioned migrations that are never
    edited once applied. Fix: a small runner that reads `schema_version` and applies each higher-numbered file once;
    give the powerplay script its own number without changing its content; keep projection versions in a
    backend-only table. Labels: `api`, `robustness`, `tooling`.
    **Status: resolved** (step 3c). `db::migrate` applies each file in `MIGRATIONS` once, in order, recording its
    version; from version 2 each runs in a transaction with its version row (version 1 cannot, as it switches to WAL).
    `002_powerplay.sql` is renamed `003_powerplay.sql`, content unchanged; existing databases (versions 1 and 2) run it
    once, harmlessly. `foreign_keys` is now set on every open. Tested with a fresh and an older database. Projection
    versions stay in `preferences`, now protected from the front end (finding 3).

27. `src-tauri/src/desktop.rs:358-586`: **Five provider commands repeat one flow, and have drifted apart.**
    `query_exobiology`, `query_route_systems`, `query_galaxy`, `query_markets` and `query_spansh` each do: consent
    check, cache read, throttle via a preference, fetch, consent re-check, cache upsert, stale-cache fallback. The
    cache `INSERT ... ON CONFLICT` statement is copied five times. Differences that look accidental rather than
    designed: `query_route_systems` (425) returns the fetch error with no stale-cache fallback, unlike the others;
    `query_galaxy` throttles per `provider_last_request:{kind}:{system}` (468), which adds a new preference row for
    every system ever searched; throttles use seconds in one place and milliseconds in others. Fix: one
    `cached_lookup` helper taking the consent key, cache key, throttle and fetch future, so policy changes happen
    once. Labels: `duplication`, `consistency`.
    **Status: resolved** (step 3b). `src-tauri/src/provider_cache.rs` holds the steps the five commands repeated:
    `read`, `store` (the one cache upsert), `is_fresh`, `as_cached` and `try_start` (request pacing, always in
    milliseconds). The five commands are rewritten on it and check consent and replay through one `allowed` closure each,
    before the request and again after it. Drift fixed: `query_route_systems` now falls back to the last report when
    throttled or when EDSM fails, like the others; the EDSM galaxy throttle is stored in milliseconds like the rest.
    Kept on purpose: Canonn's "not before" back-off, markets' provider fallback, and the per-system galaxy throttle
    (its rows are pruned at startup, finding 32). Navigation and Powerplay intelligence caches store their own raw
    formats with a 200-row cap and keep their own code. Tested.

28. `src-tauri/src/desktop.rs:54-64`: **Snapshot publishing fails silently.** `publish_main` ignores a poisoned lock
    (`if let Ok` with no `else`), a failed `snapshot()` and a failed `emit_to` (`let _ =`). If any of these fails, the
    main window simply stops updating, with nothing on screen or in diagnostics. Fix: on failure, set the connection
    status to an error the UI already shows (`connection(app, {"status":"Error"...})`), or record a diagnostic; add a
    `// WHY:` if ignoring an emit failure during shutdown is intended. Labels: `error-handling`.
    **Status: resolved** (step 2). `publish_main` logs a poisoned lock, a failed snapshot and a failed emit (finding
    29 provides the log). The snapshot also carries the connection status, so the log is the only place such a failure
    can surface; `connection()` now logs every connection error once.

29. Whole crate: **There is no logging.** The Rust code has 3 `println!`/`eprintln!` calls outside tests and no logging library;
    background failures (watcher thread, overlays, voice, providers) surface only if they happen to be written into a
    status value. The standard requires errors to be logged once with context, at the boundary that handles them.
    Without logs, support depends on users describing symptoms. Fix: adopt `tracing` (or `log` + a file writer) with
    a rotating file in the app data directory, and log at the existing boundaries: the watcher loop
    (`desktop.rs:153,194`), `publish_main`, and command errors. A new dependency needs team approval. Labels:
    `error-handling`, `tooling`.
    **Status: resolved** (step 2, decision D2). `tracing` with `tracing-subscriber` and `tracing-appender` (the
    writer half of the same project): `src-tauri/src/logging.rs` writes `frameshift.<date>.log` to the app log folder,
    daily, last 7 kept, INFO and above, no credentials or journal content. Logged so far: connection errors, snapshot
    publication, Tactical HUD settings and history, Spansh throttling, renderer recovery. Further boundaries get log
    calls as their modules are worked on.

30. `src-tauri/src/state.rs:12,22-26,259-282`, `desktop.rs:27,75-81`: **Closed sets of values are strings.**
    `Evidence.classification` holds `"CACHED"` / `"LIVE_CONFIRMED"`; `GalaxyState.mode` holds `"Legacy"`,
    `"Live Odyssey"` or `"Live"`, while the commander key built at 278-282 uses a second vocabulary
    (`"Legacy"` / `"Live"`) for the same concept; the connection status is a `Mutex<Value>` whose `"status"` string is
    matched in `connection()`; mission status strings are set in `state.rs:591,601,634`. A typo compiles and fails
    silently. The standard: use a closed `enum` with exhaustive matching. Fix: enums with `#[serde(rename = ...)]` so
    the stored and wire formats do not change. Labels: `design`, `consistency`.
    **Status: mostly resolved** (step 4b). Enums, stored and sent as the same words as before: `Classification` (used
    by `Evidence` and `ProviderResult`; also `SIMULATED` and `LOCAL_ONLY`, which only the front end sets), `GameMode`
    (`Legacy`, `Live`, `Live Odyssey`, empty before a file header; `key()` gives the commander-key word), and the journal
    `Connection` struct with `ConnectionStatus` (empty fields are omitted, so the snapshot shape is unchanged). Each has
    an `Unknown` catch-all where stored data is read, so older or newer records still load. All are generated for
    TypeScript. The browser preview's demo commander now reports `Live Odyssey`, as the desktop replay of the same
    fixture does (it said `Simulated`). Left for 4e: mission status, which lives in still-untyped mission records.
    **Status: resolved** (group 2 type work): missions are typed (`missions.rs`) with a `MissionStatus` enum for the
    five statuses.

31. `src-tauri/src/state.rs:102-108` and callers: **Identifiers are formed several different ways, and a missing one
    becomes the text `"null"`.** `id()` returns `v[key].to_string()` for non-strings, so an absent field becomes the
    key `"null"`. It is used for `ShipID` (331, 334, 499, 513), `MissionID` (593, 626), `EngineerID` (567) and
    `SystemAddress` (684, 722). A `Loadout` or `ShipyardSwap` without `ShipID` would create `ships["null"]` and set
    `current_ship` to `"null"`. System keys alone are built four ways: `address.to_string()` for
    `SystemSurvey` (806), `{address}:{body}` from JSON display for `surface_bodies` (700, 727), `address_key` with a
    `name:` fallback in `explorer.rs:57`, and a different `name:` fallback for Powerplay in `db.rs:334`. The standard
    lists inconsistent ID handling as an anti-pattern. Fix: `SystemId` / `ShipId` newtypes with one constructor that
    returns `Option`, and skip or quarantine events where the ID is missing. `unverified`: whether the game ever
    omits `ShipID` on these events; the Frontier journal manual or the stored `journal_events` table would confirm.
    Labels: `consistency`, `robustness`.
    **Status: mostly resolved** (step 3d). `state::id` returns `Option`: an event without `ShipID`, `MissionID` or
    `EngineerID` no longer creates a "null" ship, mission or engineer or sets `current_ship` to "null" (mission material
    rewards still apply). Two compound keys (engineer contribution, signal object, hotspot) keep "null" for a missing
    part through `key_part`, so stored keys still match. Tested. Left for step 4: one typed system key instead of the
    four formats.
    **Status: done** (step 4e). New `system_address.rs`: a `SystemAddress` newtype (`SystemAddress::of(event)`),
    `system_key` (the address, or `name:<lower-case name>` for journals without addresses) and `body_key`
    (`<address>:<rest>`, keeping `null:` for rows seen without any address, as stored). The explorer, surface bodies,
    hotspots, organic samples, system surveys, the Status companion, Powerplay and its database row all build their
    keys through them; `explorer::address_key` is gone. Every stored key keeps its format: a synthetic journal covering
    each key form (`system_key_state_trace`) and a 39,000-event real journal import (`journal_state_trace`, run on a
    read-only journal folder) gave identical state before and after, apart from the import's own read time. Both
    harnesses are ignored by default. Not changed: the exobiology `BodyKey` keeps its address as text, and `ShipId`
    needed no newtype after step 3d (`state::id` already returns `Option`).

### Low

32. `src-tauri/src/desktop.rs:389,427,488,544,577`: **`external_cache` is never pruned.** Rows are upserted with an
    `expires` time but expired rows are only removed by the Canonn, EliteHub and Navigation "clear" actions. Market
    and Spansh cache keys embed the whole search as JSON (511, 560), so each distinct search adds a row. Together with
    the per-system throttle preferences from finding 27, both tables grow without limit. Fix: delete expired rows at
    startup. Labels: `performance`.
    **Status: resolved** (step 3a). `db::prune_caches` runs when the database opens: it deletes cache rows that
    expired more than 30 days ago (younger expired rows stay, as the offline fallback) and all
    `provider_last_request:*` throttle rows (2-second throttles). Tested.

33. `src-tauri/src/desktop.rs:22-38`: **Which database a command uses is an unwritten rule.** `Runtime` has a `live`
    and an in-memory `demo` database. Game state follows the mode (`runtime.db()`), while preferences, caches and
    consent always use `runtime.live`, but this is not stated, and some commands mix the two:
    `select_commander` writes `selected_commander` to the mode's database (235) and `surface_selected` to live (237);
    saved builds follow the mode, so builds saved during the simulated replay vanish when it restarts. Fix: two named
    accessors (for example `state_db()` and `settings_db()`) and a doc comment on `Runtime` stating the rule. Labels:
    `clarity`, `consistency`.
    **Status: resolved** (step 3a). `Runtime` documents the rule; the fields are now `disk` (always the on-disk
    database: settings, consents, caches, window positions, the watcher's live journal state) and `replay` (the
    in-memory replay database), and `db()` is `state_db()` (the game state for the current mode). The
    `select_commander` split is intended: the selection follows the mode, so a replay never changes the live one.

34. `src-tauri/src/state.rs:716` vs `explorer.rs:277`: **Rings are detected two ways**: `ends_with("ring")` and
    `ends_with(" ring")`. Fix: one `is_ring(body_name)` helper. Labels: `consistency`.
    **Status: resolved** (step 1). `state::is_ring` ("ends with ` ring`", the stricter of the two) is used by both.

35. `src-tauri/src/explorer.rs:208-209,249-252` and `db.rs:487`: **The plotted route is stored twice**, as
    `c.explorer.route` and `c.companion["NavRoute"]`, kept in step by hand at each write; the Explorer upgrade reads
    the companion copy. Fix: keep one and derive the other where it is read. Labels: `duplication`, `design`.
    **Status: resolved** (step 3c). The plotted route lives in `explorer.route` only: `explorer::apply` no longer
    writes `companion["NavRoute"]` (and removes a copy left by older versions when the route changes); the three
    front-end readers and two test fixtures use `explorer.route`. The Explorer upgrade still reads a stored companion
    copy, which only old databases have.

36. `src-tauri/src/state.rs:20`: **Domain code reads the wall clock.** `Evidence::journal` sets `retrieved_at` from
    `Utc::now()` inside the projection, so replaying the same events gives different state, and tests cannot pin it.
    Fix: pass the time in from the caller (ingest), as `navigation::action` already takes `at`. Labels: `design`,
    `testing`.
    **Status: resolved** (step 4e). `GalaxyState::apply_at(v, source, historical, now)` holds the projection and never
    reads the clock; `Evidence::journal` takes the read time, and Operations' live-alert check uses the same `now`.
    `apply` remains as a thin wrapper that reads the clock once, at the edge. The import and the history replay use one
    read time per batch. Tested: the same events read at the same time give identical state.

37. `src-tauri/src/desktop.rs:286-299`: **The backup guard checks only the default journal folder.** `export_backup`
    refuses targets under `journal::default_directory()`, not the folder actually connected (the `journal_directory`
    preference), and compares paths without canonicalising them, so a custom or `..` path passes. Writing a new
    `.sqlite` file there does not modify journals, but it defeats the guard's intent. Fix: canonicalise and also check
    the saved journal directory. Labels: `security`, `robustness`.
    **Status: resolved** (step 2). The backup folder is resolved with `canonicalize` and compared with both the
    default and the connected journal folder (also resolved). The backup is still written to the path the user chose,
    so SQLite never sees a Windows `\\?\` path.

38. `src-tauri/src/state.rs:32`: **`Commander` derives `Default`**, and a default commander (empty `id`, `name`,
    `mode`) is not a valid one; `navigation::seed` (`navigation.rs:568`) creates such commanders during a rebuild. The
    standard: do not derive `Default` where the default is not a valid state. Fix: a `Commander::new(id)` constructor.
    Labels: `design`.
    **Status: deferred to step 4.** `Commander` has about 50 fields, `#[serde(default)]` loading of old schemas and 13
    construction sites; a constructor belongs with the typed-projection work.
    **Status: done** (step 4e). `Commander` no longer derives `Default`; `Commander::new(id, name, mode)` is the only
    way to make one. The journal (LoadGame/Commander) creates commanders through it, and the rebuild seeding
    (`navigation::seed`, `operations::seed_controls`) now carries the previous commander's name and game mode instead
    of blanks. The mining and exobiology replays use it too (the exobiology replay's "no commander loaded yet" view
    builds an explicitly unnamed one, with a WHY note). Tests use `Commander::fixture(id)`. Checked on a real
    39,000-event journal folder (read-only, through links) with one older file arriving late, which forces the
    rebuild: identical state before and after, apart from read times (`journal_rebuild_state_trace`, ignored, Unix
    only).

39. `src-tauri/src/db.rs:51-326`, `state.rs:870,1195`, `journal.rs:216`: **Test code is interleaved with production
    code.** `db.rs` puts its test module before most of the production code (Clippy "items after a test module");
    `state.rs` has two test modules; `journal.rs` has a `#[cfg(test)]` production wrapper between production
    functions. Fix: move to one test module at the end of each file (or to `*_tests.rs`, once finding 6 settles the
    layout). Labels: `convention`, `readability`.
    **Status: resolved** (step 1c and step 1). One test module at the end of `db.rs`, `state.rs` and `journal.rs`;
    the test-only `journal::reconcile_companions` wrapper now sits directly above the test module, documented.

---

## Stage 3a: Rust edges

Date: 2026-11-30. Branch `2.0.0-house-keeping` at `9de320b`, clean tree. Stage 3 was split: 3a covers the parts
that touch the outside world (network, OpenAI, Windows APIs, child processes, overlay windows, command modules);
3b covers the domain logic.

### Coverage (stage 3a)

- **Read in full (production code):** `speech_windows.rs`, `renderer_recovery.rs`, `navigation_hotkeys.rs`,
  `explorer_overlay.rs`, `navigation_overlay.rs`, `companion_window.rs`, `providers.rs`, `spansh_gate.rs`, `ai.rs`,
  `ai_tools.rs`, `tactical_hud_desktop.rs` lines 1-470 (runtime, IPC, supervisor).
- **Sampled:** `speech_local.rs` (process launch and cleanup, 130-300), `voice.rs` (`voice_enqueue`, HUD
  announcements), `surface.rs` (settings, window events), `carrier_overlay.rs` (window events),
  `powerplay_provider.rs` and `powerplay_intelligence_desktop.rs` (key handling, throttling), `markets.rs`,
  `exobiology_provider.rs`, `route_knowledge.rs`, `navigation_desktop.rs` (HTTP and size limits), and the signature
  of every Tauri command in these modules.
- **Moved to 3b:** `voice_core.rs`, the rest of `voice_library.rs` and `voice_library_desktop.rs`, `tactical_hud.rs`,
  `tactical_hud_desktop.rs` 470-655 (commands), `operations_desktop.rs`, the rest of `powerplay_desktop.rs`,
  `navigation_desktop.rs` lookup logic, and the rest of `surface.rs` and `carrier_overlay.rs`.
- **Not runnable here:** all Windows-only code (overlay hooks, SAPI, Kokoro, hotkeys, WebView2 recovery). Findings
  about it come from reading only.

### Strengths at the edges

- `spansh_gate.rs` is the model for the rest: a module doc explaining the policy, a pure, unit-tested `Gate`, a typed
  `GateError`, bounded retries, `Retry-After` support, and one process-wide gate shared by every Spansh caller.
- The Tactical HUD child process (`tactical_hud_desktop.rs`) is supervised carefully: a versioned line protocol,
  lines capped at 512 bytes, bounded channels, strict parsing of every field, heartbeat and acknowledgement
  timeouts, bounded restarts, a graceful stop then kill, and a joined supervisor thread at shutdown. The binary path
  comes only from the bundle.
- The Kokoro speech process (`speech_local.rs:131-195`) re-verifies the SHA-256 of its runtime before each launch,
  passes text as a single argument after `--` with no shell, runs at below-normal priority, and has a timeout and
  kill.
- Spansh queries are validated tightly (`#[serde(deny_unknown_fields)]`, length limits, allow-lists for every
  filter), and responses that do not look right are rejected rather than guessed at (`providers.rs:234-246`).
- The OpenAI path asks for consent, sets `store: false`, bounds tool rounds (5) and tool output (100 KB), and
  checks tool arguments (`ai.rs`, `ai_tools.rs`).
- Renderer recovery has a restart budget (3 per 10 minutes) with a test, and a bounded log with no commander data.

### High

40. `src-tauri/src/ai.rs:40-71`, with `journal.rs:98` and `db.rs:695`: **Local file paths, including the Windows
    user name, are sent to OpenAI.** `tool_data` returns commander records as stored, and nearly every stored record
    carries an `evidence` object: `get_commander_inventory` adds `"evidence": c.evidence` explicitly, and each
    material, ship, engineer, mission, hotspot and signal row has its own. `Evidence.source_id` is
    `"{journal path}:{offset}"`, where the path is the full local path
    (`C:\Users\<user name>\Saved Games\Frontier Developments\Elite Dangerous\Journal...log`). The consent text says
    "Your submitted question and requested local records are sent to OpenAI" (`Settings.tsx:462`), which a user would
    not read as including their account name and folder layout. The standard: never transmit personal data. Fix:
    build the AI payload from a redacted view: drop `evidence.source_id` or reduce it to the file name, and keep only
    the fields each tool needs. Add a test asserting no tool output contains a path separator from the journal
    directory. Labels: `security`, `privacy`.
    **Status: resolved** (step 2). `ai::redact_paths` runs on every tool result before it is sent and reduces any
    absolute path (Windows drive, UNC or Unix) to its file name, so a citation reads `Journal.<date>.log:<offset>`.
    `ai::tests::tool_output_never_carries_the_local_journal_path` builds records from a journal under
    `C:\Users\PrivateName\...` and checks every tool's output. Only whole-string paths are rewritten; no current
    record embeds a path inside a longer message.

### Medium

41. `src-tauri/src/explorer_overlay.rs:64-102,119-131,373-408,520-587`: **The notification overlay probably scans
    every process on every window event, even when nothing is showing.** A WinEvent hook on
    `EVENT_OBJECT_LOCATIONCHANGE` for all other processes (534-554), which Windows raises very frequently (cursor
    and caret movement included), wakes the overlay thread. Each wake runs `tick()`, which calls `status()` and
    therefore `game::window()` before checking whether a notification exists. `game::window()` enumerates every
    top-level window and, for each, opens the owning process and reads its image path into a 64 KB buffer.
    `notification_overlay_present` also polls `game::window()` every 25 ms for up to 4 seconds (190-213). The wake
    channel is unbounded (`mpsc::channel`, 520), drained after each tick. `unverified` in magnitude: Windows-only, not
    profiled here; Task Manager CPU for the app while moving the mouse with the overlay idle would confirm it. Fix:
    skip `game::window()` when there is no presentation and no status request; remember the game's window handle and
    process id and re-check it with `IsWindow` instead of re-enumerating; use a bounded channel of 1 with `try_send`.
    Labels: `performance`.
    **Status: partly resolved** (step 5, not measurable on Linux). Window-event wakes no longer cause a scan when no
    notification is showing (`nudge`; command wakes set `REQUESTED` and always tick; the status the settings screen
    shows refreshes on the one-second timer); each tick looks for the game window once instead of twice; the wake
    channel is bounded to one pending wake (`sync_channel(1)` with `try_send`). Left: remembering the game window's
    handle (new Windows-only `unsafe` code, not compiled here) and `notification_overlay_present`'s 25 ms polling
    while a notification waits for acknowledgement. Measured by the maintainer on Windows: see the runtime checks.

42. `src-tauri/src/speech_windows.rs`, `explorer_overlay.rs`, `navigation_hotkeys.rs`, `renderer_recovery.rs`,
    `speech_local.rs`: **About 24 `unsafe` sites across five modules, none with a `// SAFETY:` comment**, and one
    ordering problem. The standard asks for `unsafe` to be isolated in a small module, with a `// SAFETY:` comment on
    each block. Specific issues found:
    - `speech_windows.rs:90-99`: `Drop` releases the voice and then calls `CoUninitialize`, but `self.stream` is
      released only after `drop()` returns, so a COM object outlives the COM apartment on that thread. Fix: take and
      drop `self.stream` before `CoUninitialize`.
    - `speech_windows.rs:1`: "SAPI COM objects stay on one owned native worker" is stated but not enforced by the
      type system. `unverified`: whether the `windows` crate marks these interfaces `!Send`; if not, add a
      `PhantomData<*const ()>` marker to `Sapi`.
    - `explorer_overlay.rs:64-65` casts `LPARAM` back to `&mut Option<...>`; sound as used, but the invariant (the
      pointer outlives `EnumWindows`) should be written down.

    Fix: add `// SAFETY:` comments, and consider moving the Win32 calls into one `win32` module with safe wrappers.
    Labels: `robustness`, `convention`.
    **Status: mostly resolved** (step 2). The COM drop order is fixed (`stream` is released before
    `CoUninitialize`). `// SAFETY:` comments added to every `unsafe` site in `explorer_overlay.rs`,
    `navigation_hotkeys.rs` and `renderer_recovery.rs`. Left: the 12 sites in `speech_windows.rs` and
    `speech_local.rs` (Windows voice engine, may be replaced). Not compiled on Linux; confirm with a Windows build.

43. Network modules: **Provider plumbing is solved several different ways.** This extends findings 13 and 27.
    - **Rate limiting, three ways:** the in-memory `spansh_gate`; timestamps written to the `preferences` table on
      every request (`desktop.rs:377-382, 420-423, 468-482, 527-529`); and a separate exponential back-off, also in
      preferences, for EliteHub (`powerplay_intelligence_desktop.rs:143-212`). Spansh market searches pass through
      both a preference throttle and the gate.
    - **Capped response reading** is hand-written five times (`providers.rs:310`, `markets.rs:98`,
      `exobiology_provider.rs:74`, `powerplay_provider.rs:181`, `navigation_desktop.rs:225`), and the two EDSM
      paths have no cap (`providers.rs:400`, `route_knowledge.rs:63`).
    - **Errors:** two separate `FetchError` structs (`exobiology_provider.rs:56`, `powerplay_provider.rs:35`).

    Fix: generalise `spansh_gate` into a small per-host gate, and add one `fetch_json_capped(request, limit)` helper
    plus one provider error type, used by all providers. Labels: `duplication`, `consistency`, `robustness`.
    **Status: mostly resolved** (step 3b). Capped body reading is `http::read_capped` (refuses an oversized
    `Content-Length` before reading), used by all five readers and now also by the two EDSM readers that had no cap.
    One `http::FetchError` (`retry_after: Option<i64>`) replaces the two structs. Request pacing goes through
    `provider_cache::try_start`. Left as designed: the in-memory `spansh_gate` (shared by every Spansh call) and
    EliteHub's exponential back-off.

44. Tauri commands: **About a dozen commands take `action: String` plus `payload: Value` and dispatch on the
    string inside.** Examples: `navigation_action`, `operations_control`, `tactical_hud_mining_control`,
    `tactical_hud_exobiology_control`, `carrier_overlay_action`, `navigation_overlay_action`, `surface_window`,
    `voice_library_maintain`, `tactical_hud_notice`, `tactical_hud_action`. Each validates by hand and does so
    carefully, but a misspelt action only fails at runtime, the front end must mirror the strings, and the typed
    deserialisation other commands already use is bypassed (`voice_configure(Settings)`,
    `tactical_hud_sync(Presentation)`, `query_spansh(NearbySearch)` with `deny_unknown_fields`). Fix:
    `#[serde(tag = "action")]` enums per command, so Tauri rejects unknown actions and malformed payloads before the
    handler runs. Part of finding 2. Labels: `contract`, `api`, `design`.
    **Status: started** (step 4d). `navigation_action` takes a typed `navigation::NavigationAction` (`{ action, value }`,
    14 actions, each with its payload type), generated for TypeScript along with `NavigationSettings`; a misspelt
    action or a wrong payload is refused when the request arrives. The existing dispatcher is reached through
    `navigation::apply_action`, which is tested to behave exactly like the old string form. Updated callers: the
    Navigation screen, Elite Intel's route code in FrameShift (the WebSocket protocol to Elite Intel is unchanged), the
    overlay hotkeys, the navigation test fixture, one Playwright spec and `navigation-workspace-smoke.mjs`. The other
    action-string commands (overlays, HUD controls, voice library, operations) follow the same pattern as each module
    is worked on.

### Low

45. `src-tauri/src/tactical_hud.rs` (`decision`) and `tactical_hud_desktop.rs:21-42,324-333`: **HUD decisions and
    status are strings.** `decision()` returns a `&'static str` that callers compare with `== "Eligible to render"`
    (10 places in the crate); `HudStatus.process` and `.connection` are free strings. Same theme as finding 30. Fix:
    an enum with a `Display` for the on-screen text. Labels: `design`, `consistency`.
    **Status: mostly resolved** (step 4b). `tactical_hud::Decision` is an enum; `text()`/`Display` give the exact on-screen
    words, and the ten `== "Eligible to render"` comparisons now compare enum values (tests may compare with the words
    through a test-only `PartialEq<&str>`). The HUD status `reason` stays text because test mode passes through the
    settings preview's own decision. Left as text on purpose: `HudStatus.process` and `.connection`, which are only set
    and displayed, never compared.

46. `src-tauri/src/navigation_overlay.rs` (`Moved` handler in `initialize`), `carrier_overlay.rs:94-97`: **Overlay
    positions are written to SQLite on every move event** while dragging, holding the database lock, and errors are
    dropped with `let _`. `surface.rs:231-232` already throttles the same write to every 250 ms. Separately,
    `explorer_overlay.rs:493-512` builds its window by hand instead of using `companion_window::create`, repeating
    the attribute list. Fix: reuse the throttled write and the shared builder. Labels: `consistency`, `performance`,
    `duplication`.
    **Status: mostly resolved** (step 3a). `companion_window::remember_position` writes a window position at most
    once per 250 ms while it moves and always writes the final one, off the event thread; failures are logged.
    The navigation overlay, carrier overlay and surface windows use it (the surface still writes immediately on
    close). Left: the Explorer overlay window is still built by hand; it differs from `companion_window::create`
    (not focusable, starts visible), so moving it needs a Windows check.

47. `src-tauri/src/ai.rs:5-9` vs `powerplay_intelligence_desktop.rs:13-16`: **Preview credentials use two
    identities.** The OpenAI key in Preview is stored under the legacy `com.frameshift.command.engineering-preview`,
    while the EliteHub key uses the combined `com.frameshift.command.preview` that `AGENTS.md` prescribes. Fix: move
    to the combined identity, migrating an existing Preview key once. Labels: `consistency`.
    **Status: moved to step 3** (consistency). Needs a one-time keyring migration. The `keyring` crate is
    cross-platform (Secret Service on Linux), so the migration can be tested here; a Windows check confirms it.
    **Status: resolved** (step 3f). `src-tauri/src/credentials.rs` chooses the keyring service once per build (combined
    Preview or stable) for both the OpenAI and EliteHub keys. At start-up a Preview build moves an OpenAI key stored
    under the retired `engineering-preview` identity, once, and deletes the old entry; an existing key under the new
    identity is never overwritten. Tested with the keyring crate's mock store. The setup check still accepts the retired
    per-feature Preview identifiers; removing them is a release-workflow decision.

48. `src-tauri/src/ai.rs:73` vs `src/App.tsx:127,191` and `src/components/Settings.tsx:515`: **The allowed OpenAI
    models are listed in Rust and again in two front-end places.** Fix: a `get_ai_models` command or one shared
    constant. Labels: `duplication`.
    **Status: moved to step 4** (contract). Belongs with the `ts-rs` shared types.
    **Status: resolved** (step 4d). `ai::AiModel` is the one list (serialised as the OpenAI model names; the first is the
    default) and is generated for TypeScript. `src/lib/ai-models.ts` keeps the display order for the Settings menu and
    the default, checked at compile time against the generated type both ways; `App.tsx` and `Settings.tsx` use it, and
    a stored model that is no longer offered falls back to the default.

49. `src-tauri/src/tactical_hud_desktop.rs:197`, `speech_local.rs:193`, `navigation_hotkeys.rs` (`SetClipboardData(13,
    ...)`): **Win32 values as bare numbers** (`0x08000000` is `CREATE_NO_WINDOW`, `0x00004000` is
    `BELOW_NORMAL_PRIORITY_CLASS`, `13` is `CF_UNICODETEXT`). Fix: use the named constants the `windows`/`windows-sys`
    crates already provide. Labels: `clarity`.
    **Status: resolved** (step 1). `CREATE_NO_WINDOW` and `BELOW_NORMAL_PRIORITY_CLASS` come from
    `windows_sys::Win32::System::Threading`; `CF_UNICODETEXT` is a documented local constant, because windows-sys only
    defines it (as `u16`) under the `Win32_System_Ole` feature. Not compiled on Linux: confirm with the next Windows build.

50. `src-tauri/src/speech_local.rs:132-143`: **The Kokoro runtime is re-hashed before every announcement.** This is
    a deliberate integrity check (and a strength), but it reads every runtime file each time something is spoken.
    `unverified` cost. Fix if measurable: verify once per session and re-check only when file size or modification
    time changes. Labels: `performance`.
    **Status: to be measured on Windows** (step 5): the runtime checks ask for the announcement delay and disk reads
    with Kokoro. Voice work is separate from the refactoring (Supertonic may replace the engine), so no change here.

51. `src-tauri/src/tactical_hud_desktop.rs:146,149,153-161,170`: **HUD preferences and history fail silently.** A
    stored preference that no longer deserialises becomes the default with no message (`unwrap_or_default`), and
    history writes ignore errors (`let _`). Fix: report a preferences error in `HudStatus.error` (which the UI already
    shows), or add a `// WHY:` where silent defaulting is intended. Labels: `error-handling`.
    **Status: resolved** (step 2). Unreadable stored HUD settings are logged and then defaulted (a missing value is
    still a silent default); history encode, read, save and clear failures and the view emit are logged.

52. `src-tauri/src/renderer_recovery.rs:4,7`, `explorer_overlay.rs:492`: **Correction to stage 1: three lint
    suppressions exist.** Stage 1 searched for `#[allow(` and missed `#[cfg_attr(not(windows), allow(...))]`. The two
    in `renderer_recovery.rs` are explained by the comment on line 3; the `allow(unused_variables)` in
    `explorer_overlay.rs` has no explanation. Fix: add a `// WHY:` comment, or restructure so the variable is only
    bound on Windows. Labels: `tooling`, `convention`.
    **Status: resolved** (step 1). `// WHY:` added to the `explorer_overlay.rs` suppression.

---

## Stage 3b: Rust domain logic

Date: 2026-11-30. Branch `2.0.0-house-keeping` at `9de320b`, clean tree.

### Coverage (stage 3b)

- **Read in full (production code):** `hud_telemetry.rs` lines 1-60 and 370-1330 (state, `advance`, `ingest`,
  `refresh_mining`, `refresh_exobiology`, `read_status`, start of `apply_event`) and 1560-1640 (payloads,
  redaction, start of `notification_rule`); `navigation.rs` 1-120 and 575-929 (types, `apply`); `operations.rs` 1-330
  (types, `apply` up to combat handling).
- **Structure and patterns only** (every item, constant and function signature listed; risk patterns searched):
  `mining_intel.rs`, `hud_exobiology.rs`, `carrier.rs`, `powerplay.rs`, `hud_notifications.rs`,
  `explorer_notices.rs`, `tactical_hud.rs`, `exobiology_intelligence.rs`, `exobiology_conditions.rs`,
  `exobiology_context.rs`, `voice_core.rs` (plus `scripts` 300-390), and the 3a leftovers (`voice_library*.rs`,
  `operations_desktop.rs`, `powerplay_desktop.rs`, `navigation_desktop.rs`, `surface.rs`, `carrier_overlay.rs`).
- **Not read line by line:** the bodies of `mining_intel::observe`/`Trip::observe`/`recommend`,
  `hud_exobiology::record_scan`/`watch`/`hydrate`, `hud_telemetry::notification_rule` past the first rule, and
  `carrier::apply`. These are long, game-rule-heavy functions; a reviewer who knows the game rules should read them
  with their tests when they are next changed. Finding 7 already lists their size.
- **Cross-checked in TypeScript** where a finding spans the boundary: `src/lib/operations-alerts.ts`,
  `src/lib/notification-core.ts`, and which components read each mining model.

### Strengths in the domain code

- The newer modules (`mining_intel.rs`, `hud_exobiology.rs`, `hud_notifications.rs`, `tactical_hud.rs`) are typed
  the way the standard asks: enums for statuses and tiers (`Method`, `Tier`, `Status`, `ChainStatus`, `TripStatus`,
  `Priority`), typed structs, and validation on input (`Profile::validate`, `Presentation::validate`,
  `OverlaySettings::validate`). They are the model for retyping `state.rs` (finding 1).
- Collections in these modules are bounded on purpose (`MAX_SCANS`, `MAX_TRIPS`, `MAX_SALES`, `MAX_CHAINS`,
  `MAX_EXPEDITIONS`; navigation's `seen` at 256 and `clocks` at 150; operations' quotes at 32 and launches at
  256). This contrasts with the unbounded core projection in finding 24 and shows the pattern to copy.
- `operations::Preferences::normalize` (`operations.rs:46-70`) clamps and allow-lists every stored field.
- The HUD diagnostics export redacts event payloads through an explicit allow-list
  (`hud_telemetry.rs:1594-1610`), the approach finding 40 needs for the AI path.

### Medium

53. `src-tauri/src/hud_telemetry.rs:686-703,1031-1149`: **The Tactical HUD runs a second journal pipeline.**
    After every watcher scan, `Production::ingest` queries `journal_events` again by row id, re-parses each event's
    JSON and applies it through `apply_event`. It keeps its own session detection (a separate boundary query), its
    own ordering and out-of-order counters, and its own event ids, independent of `GalaxyState::apply`, which already
    saw the same events moments earlier. Each pass also runs a boundary query, a checkpoint query and a
    `COUNT(*)` over diagnostics. Two pipelines over one event stream must agree on ordering, sessions and
    duplicates, and finding 61 shows they already differ on duplicates. Fix: feed the HUD from the same `apply`
    pass (hand it each accepted event, or let it observe through `operations::apply` the way `mining_intel` and
    `hud_exobiology` already do), and keep the SQL read only for the initial catch-up. Labels: `design`,
    `duplication`, `performance`.
    **Status: performance measured, design deferred** (step 5, maintainer choice). On a database file with the real
    journal (39,000 events), a new journal event costs the HUD about 0.3 ms (session-boundary query about 0.2 ms,
    the HUD step about 0.1 ms), and only when journal events arrive; Status.json updates do not run it. Why the two
    consumers agree today: both read the one stored event stream, and copies are skipped when events are stored
    (finding 61), so the HUD sees exactly the events the projection applied. The single-pipeline rework (handing the
    HUD the events each import applied, SQL only for catch-up and session changes) changes live HUD behaviour for no
    speed gain, so it is left for when the Tactical HUD is next worked on, with in-game testing of its own.

54. `src-tauri/src/hud_telemetry.rs:1640-1650`, `src/lib/operations-alerts.ts:112-123`, `src/lib/notification-core.ts`:
    **The same journal events become alerts under different rules in different places.** Hull damage is one
    concrete case. The HUD card fires only when `PlayerPilot && !Fighter && !SRV` and is critical at 25% or below.
    The spoken alert comes from the TypeScript rule (`Health <= 0.4 && Fighter !== true`, no `PlayerPilot` or SRV
    check) and is then voiced by `voice_core.rs:371` ("Serious hull damage reported."). So damage to an SRV, or to
    the ship while it is not being flown, can be spoken but not shown, at a different threshold. Shields, fuel and
    heat have the same split between `notification_rule`, `read_status` and `operations-alerts.ts`. Fix: decide one
    owner for "which events become alerts, at which thresholds" (the Rust side already has the HUD's preferences and
    priorities), and let voice, HUD and toast surfaces subscribe to that one decision. Labels: `logic`,
    `consistency`, `duplication`.
    **Status: resolved for combat and mining** (step 3e, decision D4, rule set confirmed 2026-12-01).
    `src-tauri/src/alert_rules.rs` decides ship-safety, combat, scan and cargo alerts once: hull only for the ship being
    flown (warning at 40% or less, critical at 25% or less); shields; heat (filed under mining while a mining session runs
    without attacks); attack; interdiction; bounty and both bond types; asteroid cores; scans the active mining profile
    rates Recommended or better; hold filling then full. `operations::apply` raises them for live events (at most 10 s
    old) with a 30 s per-kind cooldown and the commander's allowed channels into `operations.alerts`; the Tactical HUD
    takes the same decisions for its cards and keeps only its wording and icons. Voice phrases the two new kinds.
    `OperationsRuntime.tsx` now only delivers new alerts. Tested in `alert_rules`, `operations_tests` and the HUD tests.
    The other front-end alert producers (arrival, Explorer discovery, Navigation, Powerplay, community
    exobiology, HGE) move to `alert_rules` when convenient during the refactoring, typically when their module is
    worked on anyway (maintainer direction, 2026-12-01).

55. `src-tauri/src/hud_telemetry.rs:846-1029`: **Typed results are flattened to JSON and read back by string
    keys.** `mining_intel::view` and `hud_exobiology::view` build their output from typed structs, return it as
    `serde_json::Value`, and `refresh_mining`/`refresh_exobiology` then read it with lookups such as
    `current["advice"]["tier"]`, `trip["status"] == "awaitingSale"`, `current["valuation"]["production"]["estimatedCr"]`
    and `chain["status"] == "analysed"`. A renamed field in the view compiles and silently stops the notification.
    Fix: have `view` return a `Serialize` struct (the front end still gets JSON) and let `hud_telemetry` use its
    fields and enums directly. Labels: `contract`, `design`, `robustness`.
    **Status: started** (step 4e). `mining_intel::view_data` returns a typed `MiningView` (with `LimpetLevel`,
    `CompletedTrip`, and the now-public `Scan`, `Advice` and `Tier`); `view` serialises it for the screens. Proven
    identical JSON for every event of all five mining replay scenarios, with and without details, before the old
    function was removed. The HUD keeps `Option<MiningView>` and `refresh_mining` reads typed fields (scan rating,
    limpet level, cargo, milestones, last completed trip). A manual harness (`mining_notification_trace`, ignored by
    default) recorded every mining notification across those scenarios; the old and new HUD produced byte-identical
    traces. **Done** (step 4e, second part): the mining trip summary is a typed
    `TripSummary` (the HUD gets its `TripBrief` subset through `TripView`), and `hud_exobiology::view_data` returns a
    typed `ExobiologyView` with `Position`, `Guidance` (`GuidanceStatus`), `Expedition` and `SaleRef`. Both were proven
    against the previous commit: identical JSON (brief and detailed views) at every step of the replay scenarios, and
    byte-identical notification traces (`mining_notification_trace`, `exobiology_notification_trace`, both ignored by
    default). Notification ids that were built from JSON strings keep their quotes, so stored history still
    deduplicates. Still untyped by design: the detailed `details` blocks, the exobiology survey and inventory, and the
    exobiology audit rows (`lastLoss`), which only the settings screens read or which are stored as free-form rows.

56. Across `mining_intel.rs:816-845`, `operations.rs:270-283`, `hud_telemetry.rs:689,1290-1293,1165-1238`,
    `hud_exobiology.rs:822`, `explorer.rs:403-405`, `tactical_hud.rs:19`: **The journal's vocabulary is re-declared
    in each module.** "Session boundary" events are listed four times and the lists differ: `mining_intel` includes
    `SupercruiseExit` and `Docked`, `operations` includes `SupercruiseEntry` but neither of those, and the HUD
    pipeline uses only `LoadGame`, `Shutdown`, `Died` and `Resurrect`. Some differences may be intended, but none is
    explained. Spelling variants are handled ad hoc in several places (`"Shutdown" | "ShutDown"`,
    `"Fileheader"`/`"FileHeader"`, `"ShipTargetted"`). `Status.json` flag bits are bare numbers (`bit(flags, 19)`,
    `n & (1 << 21)`, `1 << 30`) in at least three modules. Fix: one module for journal vocabulary: event-name
    constants with the spelling normalised once at ingest, a `StatusFlags` type with named bits, and named boundary
    sets with a comment where a module deliberately differs. Labels: `consistency`, `clarity`.
    **Status: mostly resolved** (step 3d). `src-tauri/src/status_flags.rs` names the documented `Flags`/`Flags2`
    bits with `is_set`/`any_set`; `explorer`, `tactical_hud`, `hud_exobiology` and `hud_telemetry` use it (the HUD's
    stored notification ids, built from the bit number, are unchanged). The boundary lists turned out to answer
    different questions (game session, mining location, Operations context); each is now documented where it is
    defined instead of merged. Left: the `Shutdown`/`ShutDown` spelling handling in `hud_exobiology` and
    `mining_intel`, to move with the shared journal helpers (finding 60).
    **Status: done** (step 4e): `journal_fields::event_name` settles `ShutDown` once; `operations`, `mining_intel`
    and `hud_exobiology` read it and list only `Shutdown`. (`hud_telemetry`'s replay fixtures keep their own
    `FileHeader` mapping, which renames for display rather than reading the journal.)

57. `src-tauri/src/operations.rs:113-121` (`Operations.mining: Session`) vs `mining_intel.rs` (`Trip`): **Two
    models of a mining session, both live.** `operations` counts refined and collected cargo in its own `Session`,
    ended by its own transition list; `mining_intel` tracks trips with refined totals, sales and statuses, ended by a
    different boundary list (finding 56). Both are stored in `Commander.operations` and fed by the same events. The
    first is shown by `MiningEstimates.tsx` and `OperationsCockpit.tsx`, the second by the Tactical HUD
    (`MiningIntelligence.tsx`), so two screens can report different totals for the same session. Fix: decide which
    model is authoritative (the typed `mining_intel` one looks like the successor), derive the other from it, then
    remove the duplicate. Labels: `duplication`, `consistency`, `design`.
    **Status: resolved** (step 3e, decision D3). `mining_intel::observe` reports whether it accepted an event (not
    a demo, taxi or multicrew event, not out of order, not a duplicate). The Operations session counts scans,
    motherlodes and refined units only for accepted events, and refined only for minerals mining intelligence tracks,
    so both screens count the same facts; the session keeps its own window, controls (start, pause, auto-start) and the
    counts mining intelligence does not keep (cracked, pickups, combat). The HUD's "Preview platinum threshold" is a
    preview-only control (simulated MINE/SKIP advice and built-in replay scenarios); it never affected live alerts.
    **Correction (step 4b):** the note above says mining intelligence rejects demo events. Its check compared the game
    mode with "demo", which the mode never is (the replay fixture is a Live Odyssey journal), so it never rejected
    anything; the dead check was removed in 4b. Replay events are counted like live ones, as before.

58. `src-tauri/src/mining_intel.rs` and `hud_exobiology.rs`: **Two parallel feature modules with the same
    skeleton.** Each defines `Trip`, `Sale`, a trip status enum, `observe`, `view(c, now, detail)`,
    `control(c, action, payload, now)`, `replay(scenario, cursor)` and a scope function, and each ships its replay
    fixtures in production code (`mining_intel.rs:1482-1620`, `hud_exobiology.rs:1452-1541`), used by the
    `tactical_hud_*_replay` commands. With two copies this is within the standard's "tolerate duplication twice", and
    the two domains change for different reasons. It is listed so a third HUD feature (for example combat) shares a
    trip/sale lifecycle and replay harness instead of making a third copy. Labels: `duplication`, `design`.

### Low

59. `src-tauri/src/navigation.rs:34-51,105-110`, `hud_telemetry.rs:527-545,832-838`: **More closed sets as
    strings.** `Route.kind` (`carrier`/`neutron`/`galaxy`), `Route.status` (seven values, compared in 13 places),
    `Route.granularity`, `Completion.method`, and the HUD `lifecycle` (`Disconnected`, `Replaying`, `Initialising`,
    `Degraded`, `Discovering`, `Live`). `Navigation.telemetry` is an untyped `Value` with fixed keys (`fsd`, `boost`,
    `warning`, `schedule`, `game_route`, `carrier_fuel`). Same remedy as finding 30, with `serde` renames so stored
    routes still load. Labels: `design`.
    **Status: mostly resolved** (step 4b). `RouteKind`, `RouteStatus`, `Granularity` and `CompletionMethod` are enums
    with an `Unknown` catch-all (tested: stored routes keep their words, an unknown status still loads); `Route`,
    `Waypoint` and `Completion` are generated for TypeScript and replace the hand-written `RoutePlan`. The HUD
    `Lifecycle` is an enum serialised as the on-screen words. Left for 4e: `Navigation.telemetry`, still an untyped
    `Value`.
    **Status: resolved** (group 2 type work): `Navigation.telemetry` is the typed `NavigationTelemetry` with its
    readings, generated for TypeScript.

60. About 25 small JSON helpers are re-declared across 20 modules (`norm` 3 times in the exobiology modules, `star`
    twice, `string`/`identity`/`name` variants in `carrier`, `powerplay`, `operations`, `navigation`,
    `hud_telemetry`, `hud_exobiology`, `voice_core` and others), and bundled reference data is parsed more than once:
    `exobiology-reference.json` three times (`exobiology_intelligence.rs:16`, `explorer_notices.rs:20`,
    `hud_exobiology.rs:44`) and `catalog.json` twice (`ai_tools.rs:6`, `providers.rs:38`), each into its own
    `OnceLock`. Fix: one helpers module for reading journal JSON, and one reference-data module with typed statics
    (this pairs with finding 15). Labels: `duplication`.
    **Status: partly resolved** (step 3d). Reference data is parsed once (`reference_data`): `catalog.json` and
    `exobiology-reference.json` were each parsed three times. Left: the ~25 re-declared small JSON helpers, best moved
    into one journal-helpers module alongside the typed-projection work in step 4.
    **Status: done** (step 4e). `src-tauri/src/journal_fields.rs` holds the shared readers: `event_name` (settles the
    `ShutDown` spelling once), `text`, `non_empty`, `label`, `number`, `non_negative`, `id`, `timestamp_ms`,
    `display_name` (trimmed, no control characters, length-capped) and `normalized`. `state`, `operations`,
    `navigation`, `carrier`, `markets`, `powerplay_provider`, `hud_telemetry`, `hud_exobiology`, `voice_core` and the
    exobiology modules use them; the exobiology modules share one `norm`/`star` pair in `exobiology_context`. Helpers
    that differ on purpose stay local and say so by their behaviour (Powerplay's name rejects text over 200
    characters instead of truncating; `voice_core::clean_name` strips markup for speech; `markets::stamp`
    re-formats rather than parses). The two local `identity` readers became `id`; they only read game IDs, which are
    whole numbers. Checked against the previous commit: real journal import, history rebuild, reference-data
    trace, HUD mining and exobiology traces, system-key trace and a combined synthetic journal (all earlier
    synthetic journals plus a session ending with `ShutDown` during mining, combat and exobiology): identical.

61. `src-tauri/src/explorer.rs:157`, `navigation.rs:613-656`, `hud_telemetry.rs:1116`: **Duplicate events are
    detected three ways.** Explorer hashes the event text, so the same event copied into two journal files counts
    once. Navigation remembers the `source` (path and offset), so a copy counts twice. The HUD uses
    `source:position:digest`. Fix: decide whether a copied journal is a duplicate, then use one event identity
    everywhere, ideally assigned once at ingest. Labels: `consistency`.
    **Status: moved to step 3** (consistency). Needs a decision on whether a copied journal is a duplicate.
    **Status: resolved** (step 3d, decision: a copied journal counts once). `Database::ingest` skips an event whose
    content (digest) is already stored under a different journal file; identical lines within one file are still
    separate events (two pickups in one second). Migration 004 indexes `digest`. `replay` applies the same rule in SQL
    (the first file holding an event owns it), so databases that already stored a copy rebuild correctly. Explorer,
    Navigation and the HUD now see each event once, whatever identity they use. Reproduced first, then tested.

62. `src-tauri/src/hud_telemetry.rs:513-519,697-703`: **Two quiet tricks in the HUD.** `source_range` builds a SQL
    prefix range by replacing the final `.` of `"…Journal."` with `/`, relying on `/` being the next character after
    `.` in byte order. It is correct but needs a `// WHY:` comment. Separately, `session_boundary` turns a database
    error into "no session" (`.ok().flatten()`), so the HUD shows "Discovering" when the database is failing. Fix:
    the comment, and propagate the error so the lifecycle becomes `Degraded`. Labels: `clarity`, `error-handling`.
    **Status: partly resolved** (step 1). `source_range` is documented. Propagating the `session_boundary` error moves
    to step 2 with the other error-handling fixes.
    **Status: resolved** (step 2). `session_boundary` returns `Result`; the watcher propagates the error, which
    becomes a connection error (shown, logged, HUD marked Degraded).

63. `src-tauri/src/navigation_desktop.rs:125-140`: **The navigation lookup cache read hides database errors and uses
    a different database.** `.ok()` turns a query failure into a cache miss, and the read goes through
    `runtime.db()` (the mode's database) while every other provider cache uses `runtime.live` (finding 33). Fix: use
    `optional()` with error propagation and the same database as the other caches. Labels: `error-handling`,
    `consistency`.
    **Status: moved to step 2** (error handling), with the database choice in finding 33.
    **Status: partly resolved** (step 2). The cache read propagates database errors (`.optional()`); an unreadable
    entry is a documented miss. The database choice stays with finding 33 (step 3).
    **Status: resolved** (group 2). The lookup cache reads and writes `runtime.disk`, like every other provider cache
    (the rule documented on `Runtime`). In practice it already used the on-disk database, because `access` refuses
    lookups during the replay; naming it closes the gap between that check and the separate database fetch.

---

## Stage 4: TypeScript `src/lib/`

Date: 2026-11-30. Branch `2.0.0-house-keeping` at `9de320b`, clean tree.

### Coverage (stage 4)

- **Read in full:** `bridge.ts`, `store.ts`, `updates.ts`, `use-powerplay-intelligence.ts`, `operations-alerts.ts`
  (first 100 lines, the rule section), `slef.ts` (export and import), `explorer.ts` value rules (55-115).
- **Sampled:** error handling in every workspace and settings store (`explorer-`, `market-`, `powerplay-workspace.ts`,
  `notifications.ts`, `voice.ts`, `tactical-hud/store.ts`), `notification-core.ts` (types and the
  `NotificationManager` outline), `exobiology-intelligence.ts` imports.
- **Swept across all ~110 modules:** imports into `components/` (none), React and zustand use, module-level `let`,
  `localStorage`/`persist` users, bundled-data imports, casts and non-null assertions per file, untested modules,
  hash and helper copies.
- **Not read line by line:** the large pure-logic modules (`system-intelligence.ts`, `engineer-planner.ts`,
  `builder.ts`, `markets.ts`, `mining-console.ts`, `engineers.ts`, `arrival-alerts.ts`, `catalog.ts`,
  `tactical-hud/paint.ts`). Apart from `paint.ts` these all have test files. Their size is covered by finding 7 and
  their `!`/`as` counts by finding 20 (hot spots: `markets.ts` 18, `arrival-alerts.ts` 16, `mining-console.ts` 15).
- **Corrections made to earlier findings:** finding 4 (most `.catch(() => {})` sites do report errors; narrowed to
  the Explorer workspace and lowered to `low`) and finding 10 (nine copies of the write-chain idiom, not five).

### Strengths in `src/lib`

- Layering holds: nothing in `src/lib` imports from `src/components`.
- Pure domain logic is well tested; almost every untested module is a stateful or I/O one (finding 68).
- `updates.ts` is a good model: dependencies are injected so the controller is testable, phases are a closed union,
  and the security boundary is stated in a comment (the plugin verifies signatures; the renderer never supplies URLs
  or keys).
- Hooks that fetch guard against stale responses with generation counters and context keys
  (`use-powerplay-intelligence.ts:68-118`), and deduplicate concurrent identical requests.
- Most stores already report failed saves through an `error` field that the screen shows (see corrected
  finding 4).

### Medium

64. `src/lib/bridge.ts:19-274,278-391`: **The browser preview runs a second, hand-written copy of the journal
    projection, and it has drifted.** For browser preview, `replay()` re-applies `fixtures/demo.jsonl` in TypeScript,
    mirroring `state.rs` `apply` for about 20 events. The desktop app's `start_demo` replays the same file through
    the real Rust code (`desktop.rs:301-321`). The copies already disagree: hotspots are keyed
    `${BodyName}:${Type}` (line 219) instead of Rust's `{SystemAddress}:{body}:{kind}`; materials are keyed by
    `m.Name` as written (141) instead of lower case; `Rank` is stored as `{ Rank: e }` (228) instead of per event.
    So UI work and Playwright runs in the browser see a different state shape from the app. The same module is also
    the Tauri adapter and a fake backend for about 20 commands, with module-level mutable `preview` state. Fix:
    generate the demo snapshot from Rust (a test or small binary that applies `demo.jsonl` and writes the snapshot
    JSON), import that file as static data, and move the fake backend into its own `preview-backend.ts`. Labels:
    `duplication`, `design`, `contract`.
    **Status: done** (step 4f). `db::demo` imports `fixtures/demo.jsonl` the way real journals are imported; the
    desktop `start_demo` uses it, and `db::tests::export_demo_state` (part of `npm run types`, checked for
    staleness in CI) writes the resulting state to `src/lib/generated/demo-state.json` with a fixed read time
    (`Database::with_read_time`), so the file is the same on every run. The browser preview loads that file; the
    TypeScript replay (about 250 lines) is gone, and so are the station routines in `station-location.ts` that only
    it used (their tests now set up the state the Rust projection writes). The fake backend moved to
    `preview-backend.ts`; `bridge.ts` is the Tauri adapter only (43 lines, now under the full lint rules). Left:
    `advance_demo` in the preview still makes one hand-written step, because it stamps the current time.

65. `src/lib/explorer.ts:59-95` vs `src-tauri/src/explorer_notices.rs:35-110`, and `src/lib/exobiology-predictions.ts`,
    `exobiology-context.ts`, `galactic-region.ts` vs `src-tauri/src/exobiology_context.rs`, `exobiology_conditions.rs`,
    `exobiology_intelligence.rs`: **Game rules are implemented in both languages.** Both sides import the same
    bundled data (`catalog.json`, `exobiology-*.json`, `galactic-region-map.json`) and compute body values and
    exobiology predictions independently. The cartographic value formula already differs at the edges: Rust returns
    no value when `TerraformState` is missing, while TypeScript computes one with a note, and TypeScript returns `0`
    for belt clusters. So the notification overlay (Rust) and the Explorer screen (TypeScript) can disagree about
    the same body. Fix: one owner per rule. Either compute in Rust and send results to the screen, or, until that is
    done, keep one table of test vectors that both test suites run. Labels: `duplication`, `consistency`, `contract`.
    **Update (step 1c):** the Rust cartographic formula turned out to be dead code (finding 84) and was deleted, so
    the overlay/screen disagreement described above never reached users. The exobiology half of this finding stands.
    **Status: exobiology checked** (step 4f), using the interim fix above ("one table of test vectors that both test
    suites run"). `exobiology_intelligence::tests::export_exobiology_prediction_vectors` (part of `npm run types`,
    checked for staleness in CI) takes every species' baseline body from the OD comparison corpus and applies 37
    changes, stored as data: each input removed in turn, no system context or coordinates, temperature, gravity and
    pressure on and just past each rule bound, matching and other genus, zero and two biological signals,
    non-landable, mismatched atmosphere type, two other galactic regions, an M-star-only and a white-dwarf-only
    system, water-magma volcanism and a polonium surface. It records what the Rust engine predicts (species,
    tentative, supported): 3,544 vectors, about 1.1 MB, used only by tests. `src/lib/exobiology-prediction-vectors.test.ts`
    applies the same changes to the TypeScript engine; all 3,544 match, and every kind of change alters some
    species' prediction, so the vectors exercise the rules rather than pass trivially. The two engines remain; the
    long-term fix (one owner, Rust, sending results to the screens) is left for when the exobiology screens are next
    reworked.

66. `src/lib/store.ts:337-339`, `explorer-workspace.ts`, `hge-workspace.ts`, `mining-console.ts`, `ships-studio.ts`,
    `system-workspace.ts` vs `set_preference` users: **User settings are persisted two ways, and some in both.** Six
    zustand stores persist to WebView `localStorage` (`frameshift-ui-v1`, `-explorer-v1`, `-hge-operations-v1`,
    `-mining-console-v1`, `-ships-studio-v1`, `-system-intelligence-v1`). Powerplay, market, notification, voice,
    navigation-overlay and HUD settings go through Rust into SQLite. The Explorer workspace is in both
    (`frameshift-explorer-v1` and `set_explorer_workspace`), and so is the selected commander (`store.ts` persists
    `selected`, while `App.tsx:153` also stores it in Rust as `selected_commander`). `localStorage` is not part of the
    SQLite backup (`export_backup`) and is lost if the WebView data is reset, so a restored backup brings back only
    half of a user's settings. Fix: keep user settings in SQLite through Rust, with one owner for each value, and use
    `localStorage` only for per-device conveniences such as panel sizes. Labels: `consistency`, `design`.
    **Status: resolved** (step 3f, decision D5). `src/lib/settings-storage.ts` is the storage for all six persisted
    stores: before the first render `main.tsx` reads each from SQLite (`ui:<store name>`) and rehydrates the stores, so
    screens never draw with defaults first; changes write through to SQLite in order. A store found only in WebView
    storage is moved once and removed there; when both exist SQLite wins; a failed move keeps the WebView copy and
    shows an error. Preview and stable stay separate (separate databases). The browser preview keeps WebView storage.
    Tested (`settings-storage.test.ts`); the Playwright fixture keeps `ui:` keys like the database. Settings are now in
    the SQLite backup. Known limit: one stored preference is capped at 1 MB; a larger Ships Studio draft set would fail
    to save and show an error.

67. `src/lib/store.ts`: **One global store holds unrelated concerns, plus dead state.** `useApp` holds the backend
    snapshot, the current page, dashboard layout, three favourites lists (`favorites`, `favoriteSystems`,
    `favoriteStations`), the builder tab, discovery requests, materials-widget settings, search radii, arrival alerts
    and the error banner. Dead or vestigial: `systemNotifications` and `arrivalPopupActive` are declared and
    initialised but used only by one test; `widgetIds`, `legacyDefaultLayout`, `migrateDashboardLayout`,
    `referenceLayout` and `migrateRedesignedDashboardLayout` (34-121) exist only to feed
    `migrateConsoleDashboardLayout`, which keeps nothing but `sizes` (124-132). The standard asks for one
    responsibility per unit. Fix: split into small feature stores (navigation, layout, favourites, discovery
    requests), delete the dead fields, and reduce the layout migration to the `sizes` it actually keeps. Labels:
    `design`, `dead-code`.
    **Status: partly resolved** (step 3f). Dead state deleted (`systemNotifications`, `arrivalPopupActive`), and the
    three superseded layout migrations with their two default layouts and three tests: they only fed
    `migrateConsoleDashboardLayout`, which keeps the four console sections' sizes, so the version migration is now that
    one step (checked by the console migration test and the four Playwright layout-version tests). `store.ts` went from
    416 to 306 lines. Not done: splitting `useApp` into feature stores. It is used by 47 files and its remembered parts
    would need a second migration out of `frameshift-ui-v1`. Decision (2026-12-01): move one slice at a time when its
    feature is worked on.

68. `src/lib/` untested modules: **The stateful and I/O layer is the untested part.** Without any test:
    `tactical-hud/paint.ts` (455 lines), `use-powerplay-intelligence.ts`, `surface-client.ts`, `notifications.ts`,
    `powerplay-workspace.ts`, `use-exobiology-community.ts`, `carrier-client.ts`, `explorer-workspace.ts`,
    `market-workspace.ts`, `navigation-overlay.ts`, `voice.ts`, `use-route-knowledge.ts`, `use-engineer-pins.ts`,
    `use-engineering-planner.ts` and others. These hold the save chains (finding 10), error reporting (finding 4) and
    stale-response guards, which is where regressions hide. Fix: tests with a mocked `command`, in the style of
    `route-voice.test.ts` and `navigation-action.test.ts`, starting with the workspace stores. Labels: `testing`.
    **Status: ongoing.** Tests are added module by module as each comes off the ESLint list. Added in steps 1 and 2:
    `use-tauri-event`, `consent`, `utils` (`fnv1a32`).
    Group 2: tests for the workspace stores and clients with a mocked `command` (and `listen` where events matter):
    `powerplay-workspace`, `market-workspace`, `use-engineering-planner`, `use-engineer-pins`, `carrier-client`,
    `voice`, `navigation-overlay`, `source-row` (52 tests). They cover loading with defaults and limits, one load per
    scope, saves in order, failed loads and saves, and stale answers after a switch; each guard was checked by
    breaking it. One bug found and fixed: when reading the trading workspace failed, the next change saved an empty
    workspace over the stored alerts and routes; a workspace that failed to load is now never saved. Then
    `use-route-knowledge` (batches of 50, 2.1 s apart, cache only while not watching, a one-minute pause after EDSM
    fails), `surface-client`, `ship-build-voice`, `studio-navigation`, the Powerplay intelligence preferences and the
    HUD's surface distances (23 more tests).
    **Status: mostly resolved.** Not covered: the `usePowerplayIntelligence` and `useExobiologyCommunity` query hooks
    (their React Query wiring; the parsing they use is tested) and `tactical-hud/paint.ts` (canvas drawing, checked by
    the HUD's browser tests).

### Low

69. `src/lib/operations-alerts.ts:17-50,79-95`: **A third set of mining alert rules.** The TypeScript rules (cargo at
    90% full; notable composition at 20% or more platinum, painite or low-temperature diamonds) sit alongside the
    Rust `mining_intel` recommendation tiers and the HUD's cargo warnings. They read `operations.mining` (finding 57)
    and feed voice (finding 54). Resolve together with findings 54 and 57. Labels: `duplication`, `consistency`.
    **Status: resolved** (step 3e). The TypeScript rules in `operations-alerts.ts` are gone; the file only presents a
    backend alert as a notification. Composition uses the mining profile's per-mineral rating, cargo uses mining
    intelligence's levels.

70. `src/lib/slef.ts:96-115`: **The SLEF import treats unknown input as `any`.** `raw.map((entry: JournalRecord) =>
    ...)` turns the `unknown` file content into `Record<string, any>`, so `appCustomProperties.plannedFuel` and
    `plannedCargo` are copied into the build without a type or range check. The structural checks around them are
    good. Fix: narrow from `unknown` (or a schema, if one is adopted under finding 6) and clamp the two numbers. This
    is a concrete instance of findings 1 and 20 at a user-input boundary. Labels: `robustness`.
    **Status: resolved** (step 2). `plannedFuel` and `plannedCargo` are accepted only as finite non-negative numbers,
    otherwise 0 (capacity is still checked by build validation). Tested in `planning.test.ts`. ESLint batch 5 narrowed
    the whole envelope from `unknown`: every field is checked through `source-row` before use, with the same errors.

71. `src/lib/operations-alerts.ts:11-15`, `src/lib/scan-species.ts`, `src/components/NavigationRuntime.tsx`: **The
    same FNV-1a hash helper is written three times.** Fix: one exported `hashId()` in `utils.ts`. Labels:
    `duplication`.
    **Status: resolved** (step 1). `fnv1a32` in `src/lib/utils.ts`, pinned to the published FNV-1a vectors by
    `utils.test.ts`. It hashes per code point like two of the three copies did; the third (`scan-species`) hashes
    game-supplied ASCII names, so no stored id changes.

---

## Stage 5a: React `src/components/`

Date: 2026-11-30. Branch `2.0.0-house-keeping` at `9de320b`, clean tree.

### Coverage (stage 5a)

- **Swept across all 101 component files (30,300 lines):** store subscriptions, effects, intervals and listeners
  (each add matched against its cleanup), Tauri event listeners, list keys, direct backend calls (every
  `command('...')` name and call site), consent reads and writes, inline styles, suppressions, `localStorage`,
  `fetch`, default exports, and test coverage.
- **Read in full:** `App.tsx` lines 87-346 (shell, effects, routing), every effect in `Commodities.tsx`, the consent
  controls in `Settings.tsx`, the request and cancellation logic in `SystemSearch.tsx` (203-335, `query_galaxy` call
  sites), every `query_galaxy` call site, and the rules editor in `tactical-hud/MiningIntelligence.tsx`.
- **Profiled, not read line by line:** the ten largest screens (hook and command counts per file). Their size is
  finding 7.
- **Why 5b is optional:** the sweep found the cross-cutting problems (consent, data loading, direct backend calls,
  test gating). What a line-by-line read of each large screen would add is mainly where to split it, and that advice
  is most useful when someone is about to change that screen. Recommendation: when a large screen is next touched,
  run `/check-code-integrity` on that change and split the screen as part of the work.

### Strengths in the components

- Every store read uses a selector (`useApp((s) => s.page)`); none subscribes to the whole store, so a snapshot
  update does not re-render every consumer.
- Every interval and DOM listener has a matching cleanup (the one apparent imbalance, `ShipModelCanvas.tsx`, is on
  `OrbitControls`, which is disposed). Async Tauri listeners use a `disposed` flag so a late subscription is undone
  (`App.tsx:92-109, 158-204`).
- `SystemSearch.tsx` cancels superseded requests with `AbortController` and context tickets (203, 284, 354-592), as
  the standard asks; it is the model for finding 11.
- `Settings.tsx` writes consent correctly: the UI changes only after the write succeeds, and failures are shown
  (`action()`/`preference()`, 150-164).
- Screens are reset by remounting with `key={`${c?.id}:${demo}`}` (`App.tsx:237-321`), a clean way to avoid one
  commander's state leaking into another's.
- No `dangerouslySetInnerHTML`, `fetch`, `localStorage` or lint suppressions in components.

### Medium

72. `src/App.tsx:178-195`, `src/components/MaterialDetails.tsx:608`, `Commodities.tsx:151-159,735-742`,
    `src/lib/use-exobiology-community.ts:28`, `src/components/explorer/ExobiologySettings.tsx:36-52`: **Privacy
    consent has no single owner in the UI.** Consent flags are read in five places by three mechanisms: loaded once
    by `App` and passed down as props, read again by individual components in their own effects, and read through
    React Query. `MaterialDetails` re-reads `spansh_opt_in` at mount instead of using `App`'s value, so turning
    consent off in Settings does not reach it until it remounts. `Commodities` flips the EDData checkbox before
    writing and ignores a failed write (`void command('set_preference', ...)`), so the box can show consent the
    backend does not have; its read at 153 has no `.catch`. Rust still enforces consent on every request, so nothing
    is sent without it, but the screens can say otherwise. Fix: one consent store, loaded once and written only
    through a function like Settings' `preference()` (update after success, show failure). Labels: `consistency`,
    `privacy`, `error-handling`.
    **Status: resolved** (step 2). `src/lib/consent.ts`: `useConsent(key)` and `setConsent()` share one cached
    value per consent, changed only after the backend stored it. `MaterialDetails`, `Commodities` (now showing a failed
    write), `ExobiologySettings`, `use-exobiology-community` and the Settings consent toggles use it. `App` still loads
    the three consents it passes down as props, and Settings updates both together. Tested.

73. `.github/workflows/linux-build.yml`, `playwright.config.ts:7`: **The UI test suite never runs in CI.** Most
    UI behaviour is covered by 58 Playwright specs in `tests/ui/`; only 22 of 101 components have unit tests. CI runs
    `npm test` (Vitest) and `cargo test` only, and the Playwright config pins `channel: 'msedge'`, so the specs
    cannot run on the Linux CI runner or a Linux developer machine without Edge. In this audit they could not be run
    at all. Fix: run Playwright's bundled Chromium in CI (keep Edge as an optional local project if Windows fidelity
    matters), and add `npm run test:ui` to the workflow. The fixture bridges those specs rely on are reviewed in
    stage 6. Labels: `testing`, `tooling`.
    **Status: resolved** (step 2). `playwright.config.ts` uses Edge on Windows and the bundled Chromium elsewhere
    (`PLAYWRIGHT_CHANNEL` overrides). All 262 tests pass on Chromium on Linux. New `ui` job in `checks.yml` runs them
    and uploads `test-results/` as an artifact. `material-artwork.spec.ts` also wrote into tracked files
    (`docs/artwork-previews/`); it now writes to `test-results/artwork-previews/` (completes finding 78 for specs).

74. `src/components/` (78 call sites in 31 files, 36 distinct commands): **Screens call the backend directly.**
    Command names and argument shapes are written inline in components, for example `query_galaxy` in 15 places
    across `DockedLocation.tsx:121`, `Galaxy.tsx:37-54`, `MissionRoute.tsx:65` and `SystemSearch.tsx:299-446`, and
    `get_preference`/`set_preference` 17 times. The same lookup is handled differently at each site: React Query with
    a one-hour `staleTime` in `DockedLocation`, React Query without one in `Galaxy`, direct `await` with manual state
    in `MissionRoute` and `SystemSearch`. This is where findings 2 (untyped contract), 11 (two loading mechanisms)
    and 72 (consent) take root. Four of the `query_galaxy` sites are in the dead `Galaxy` component (finding 18).
    Fix: small typed client functions or hooks in `src/lib` per feature (for example `useEdsm(kind, system)`), so
    screens call those and the contract lives in one place. Labels: `design`, `contract`, `duplication`.
    **Status: started** (step 4d). A Rust test reads the commands registered in `generate_handler!` and writes
    `src/lib/generated/commands.ts`; `command()` accepts only those names, so a misspelt, renamed or removed command no
    longer compiles (all 77 current call names matched). The CI staleness check covers the file. Next: typed arguments and
    results per command, and moving inline calls out of components into feature modules or React Query hooks as each
    screen is worked on.
    **Status: resolved** (group 2). Screens no longer name backend commands: each command has one typed function in
    the module that owns its feature, with its arguments and result typed there. New modules: `edsm.ts`
    (`queryEdsm`, the five lookup kinds the backend accepts), `preferences.ts`, `journal-connection.ts`,
    `assistant.ts`, `database.ts`, `saved-builds.ts`, `operations-control.ts` and `tactical-hud/client.ts`; others
    went into their feature's existing module (`querySpansh` in `spansh.ts`, overlay calls in `notifications.ts`,
    `announce` in `voice.ts`, Powerplay, Explorer and exobiology calls in theirs). Preferences read in screens are
    `unknown` and checked where used. The one exception is `VoiceLibrary.tsx`, which passes voice-library commands
    through a generic helper; it stays with the voice-engine work. Not done: the typed command map (name to argument
    and result types) for the data layer, which still calls `command` directly.

### Low

75. `src/components/Commodities.tsx:116-131,160-181,196-199`: **Effect hygiene without a hooks linter.** An effect
    resets 12 pieces of state when the scope changes, although `App` already remounts the screen on the same change;
    the request effect lists `[request?.serial, workspace.ready]` but also reads `c` and other `request` fields; and
    the workspace is saved on every query change, so each keystroke becomes a `set_preference` write. The standard
    asks for complete dependency lists. Fix: adopt `eslint-plugin-react-hooks` with finding 9 and let it list the
    remaining cases; drop the redundant reset; debounce the save. Labels: `robustness`, `performance`, `tooling`.
    **Status: resolved** (ESLint batch 4). The scope reset and the one-time load of the saved workspace are adjusted
    during render, a request from another screen sets its state during render and the effect only marks the system and
    clears the request, and the save runs through an effect event once the workspace is loaded. The save still runs on
    each change (no debounce); the settings store serialises writes.

76. `src/components/tactical-hud/MiningIntelligence.tsx:56`: **An editable list uses index keys.** Rules can be
    added and removed (62), and each is keyed by its index. Inputs are controlled, so values stay correct, but
    removing a rule shifts DOM identity and can move focus. The other 27 index keys in components are on static or
    append-only lists and are fine. Fix: give each rule an id. Labels: `robustness`.
    **Status: resolved** (group 2). Stored rules keep their format (no id); the editor keeps a key per rule beside
    them, added and removed with the rule, so removing one no longer moves the inputs or focus of the rules after it.

77. `src/App.tsx:87,90,92-109`, `ShipModelCanvas.tsx:20`, `tactical-hud/TacticalHudSettings.tsx:56`: **Small
    shell inconsistencies.** One effect is written on a single 300-character line (90, a Prettier gap), and the
    navigation-settings and carrier-settings listeners are two copies of the same effect. Three components use
    default exports, while the standard prefers named exports. Fix: format; extract a `useTauriEvent(name, handler)`
    hook; keep a default export only where `React.lazy` needs one, with a `// WHY:`. Labels: `readability`,
    `convention`.
    **Status: resolved** (step 1). Line 90 was fixed by the Prettier pass. The two listener effects became
    `useTauriEvent(name, handler)` (`src/lib/use-tauri-event.ts`, with a test). `App` is a named export; the two
    `React.lazy` components keep a documented default export.

---

## Stage 6: tests, scripts, native code, docs

Date: 2026-11-30. Branch `2.0.0-house-keeping` at `9de320b`, clean tree.

### Coverage (stage 6)

- **Tests:** all 93 Vitest files swept (skips and focus, assertion counts, real-clock use); all 16 Playwright fixture
  bridges measured for emulated commands; `navigation-fixture.mjs` read in full earlier in this session; Rust test
  layout counted (195 tests, 26 inline modules, 5 `*_tests.rs` files).
- **Scripts:** all 83 files checked for references from `package.json`, CI, docs and other scripts; smoke-script
  build targets listed; `publish-source-release.mjs` read in full for credential handling; the Preview build stubs
  read.
- **Native:** `native/tactical-hud/main.cpp` input parsing and the CMake test setup read; platform files
  (`windows.cpp`, `x11.cpp`, `probe.cpp`) not reviewed line by line.
- **Docs:** every file path named in the 122 Markdown docs, `README.md`, `AGENTS.md` and `CODING_STANDARD.md` checked
  for existence; docs searched for retired Preview identities; screenshots inventoried. Prose accuracy was not
  checked beyond these mechanical tests.

### Strengths

- Documentation references are accurate: of 123 file paths named in docs, the only missing one is a build output.
- The native renderer validates every frame field with explicit bounds (size, card and row counts, monitor range,
  hotkey shape, increasing ids), matching the Rust side, and has a protocol self-test that CI runs through `ctest`.
- No skipped or focused tests, and every test file has at least as many assertions as tests.
- The private release publisher takes the GitHub token from the git credential helper, sends it only in request
  headers and never logs it.

### Medium

78. `docs/screenshots/` (853 files, 480 MB), 32 of 58 `tests/ui/*.spec.ts`, 44 `scripts/*-smoke.mjs`: **Test runs
    rewrite hundreds of tracked screenshots.** The screenshots are committed directly (no Git LFS; the repository pack
    is 670 MiB), and the UI specs and smoke scripts write new ones into `docs/screenshots/` as they run, so every test
    run leaves binary changes in the working tree; 121 commits in the last 60 days touched them. Tests that modify
    tracked files are hard to run casually and easy to commit by accident. Fix: write run output to
    `test-results/` (ignored); keep a small curated set of documentation images, in LFS if they must stay in git.
    Shrinking the existing history would rewrite it, so that is a separate team decision. Labels: `tooling`,
    `testing`.
    **Status: partly resolved** (step 1, decision D7). All Playwright specs now write to `test-results/screenshots/`
    (git-ignored). Smoke scripts still write to `docs/screenshots/`; see finding 79.

79. `scripts/*-smoke.mjs` (47 files, about 15,000 lines): **A second, unmanaged test suite.** The smoke scripts drive
    packaged Windows Preview builds with synthetic journals and assert on the results. None runs in CI or from
    `package.json`, and 16 scripts are referenced from nowhere. Nine still default to executables from the retired
    per-feature Previews (for example `.tools/hge-preview/FrameShift-Command-HGE-Preview.exe`,
    `.tools/trading-preview/FrameShift-Trading-Preview.exe`), which `AGENTS.md` says are no longer built;
    `exobiology-intelligence-smoke.mjs` is a 3-line redirect, and the `build-*-preview.ps1` scripts are 4-line
    forwarders. It is unknown which smoke scripts still pass. Fix: go through the list with the maintainer, delete
    the retired ones, point the rest at the combined Preview, run them from one documented entry point (for example
    `npm run smoke:native`), and record in `AGENTS.md` when they are expected to run. Labels: `testing`,
    `dead-code`.
    **Status: partly resolved** (step 1, decision D6). `docs/SMOKE-TESTS.md` records when each kind of script runs and
    the known gaps (there are 46 scripts, not 47). Repointing the eight retired-Preview defaults and the screenshot
    output needs a Windows run of each script.

80. `tests/*-fixture.mjs`, especially `tests/navigation-fixture.mjs:114-165`: **Test fixtures re-implement backend
    behaviour.** Playwright specs run against fixture bridges that build snapshots by hand in the Rust shape
    (`system-fixture.mjs` 282 lines, `dashboard-fixture.mjs` 232, `explorer-fixture.mjs` 192), and
    `navigation-fixture.mjs` re-implements 13 `navigation_action` cases. Drift is already visible: restarting a finished
    route had to be added to the fixture by hand in this session, and the fixture's `confirm` never sets
    `status = 'completed'`, which `navigation.rs` does. UI tests can therefore pass against behaviour the app does not
    have. Fix: generate fixture snapshots from Rust (the same mechanism proposed in finding 64), and limit fixtures
    to canned responses, with behaviour asserted in Rust tests. Labels: `testing`, `duplication`.
    **Status: moved to step 4.** Generating fixture snapshots from Rust belongs with the `ts-rs` work (finding 64).
    **Status: behaviour resolved** (step 4f). Maintainer choice: a checked copy rather than canned responses (the UI
    creates random route ids and time-based states, so canned responses would have to replay each spec's clicks in
    Rust). `navigation_tests::export_navigation_action_vectors` (part of `npm run types`, checked for staleness in
    CI) writes 32 vectors to `src/lib/generated/navigation-action-vectors.json`: every action the fixture handles,
    with the state before, the request and the state after or the error, including completion, invalid indexes,
    acting without an active route, pausing the previously tracked route, ship binding, unreviewed activation, empty
    names, deleting the active route, copy/reverse naming and order, and saving over the active route.
    `src/test/navigation-fixture.test.ts` runs the fixture's `applyNavigationAction` over them and compares what the
    screens read. The first run failed 17 of 32 (the drift this finding described, and more); the fixture now follows
    `navigation::action` and passes all of them. The specs install the bridge through `navigationBridgeScript()`.
    The other fixtures only give canned answers (preferences, saved builds, provider replies, call recording). Left:
    the hand-built snapshot fixtures (`system`, `dashboard`, `explorer` and others) can still drift in shape; with
    the generated types they can be checked by moving them to TypeScript, best done when each is next edited.

81. `docs/` (14 feature docs, for example `MINING-COMPACT-CONSOLE.md`, `SHIPS-STUDIO.md`,
    `MATERIALS-SURFACE-TRACKER.md`, `ENGINEERING-PLANNER-PREVIEW.md`, `DASHBOARD-CONSOLE.md`, last edited 14-23
    October): **Docs still describe the retired per-feature Previews.** These pages give per-feature Preview identifiers
    (`com.frameshift.command.<feature>-preview`) and build scripts, while `AGENTS.md` and `docs/PREVIEW.md` define one
    combined Preview. `docs/` also mixes about 100 current reference pages with historical records (`BUILD-0.3.2.md`,
    `PHASE-12-VOICE-REPORT.md`, 26 `RELEASE-*.md`, `*-preview-build.json`, `PREVIEW-0.3.0-*.json`) with no index to
    tell them apart. The standard: docs must not contradict each other. Fix: update the Preview sections of the 14
    docs; move historical records under `docs/history/`; add a short `docs/README.md` index. Labels: `docs`.
    **Status: done** (group 1 after step 5). The 14 pages that describe a per-feature Preview build now open with a
    note pointing to the single combined Preview (`npm run desktop:preview`, identity `com.frameshift.command.preview`)
    and saying the old build scripts forward to it; their history is kept as written. `docs/README.md` indexes the
    folder: start pages, 58 current reference pages, 21 feature delivery records, release reports, and the
    machine-written records described by pattern. Files were not moved into `docs/history/`: the smoke scripts write
    their verification files and screenshots into `docs/` (decision D6 keeps them), so moving would mean editing
    them and every cross-link for no reader benefit the index does not already give.
    **Status: open.** A docs reorganisation (history folder, index, Preview sections) is best done as its own step,
    since moving files breaks links.

### Low

82. 14 Vitest files, for example `src/lib/mining-console.test.ts:11` and `sample-collection.test.ts:49-65`: **Some
    unit tests read the real clock** without fake timers, using it as a base for freshness checks. This is
    deterministic unless a slow run crosses a freshness window, so the flake risk is small. Fix: `vi.setSystemTime` in
    those files. Labels: `testing`.
    **Status: resolved** (group 2). The eight test files that still read the real clock pin it to a fixed time
    (`vi.useFakeTimers({ toFake: ['Date'] })` with `vi.setSystemTime`; only `Date` is faked, so timers stay real).

83. `.github/workflows/linux-build.yml:62-105`: **Correction to the stage 1 gates table.** The CI Preview job also
    builds the native Tactical HUD, runs its protocol self-test (`ctest`) and checks that the binary is in the deb,
    rpm and AppImage bundles. Stage 1 listed only `npm test`, `cargo test` and the Tauri build. The rest of
    finding 9 stands: no formatting, Clippy or lint gate. Labels: `tooling`.
    **Status: no action** (correction only).

## Findings added during refactoring

84. `src-tauri/src/explorer_notices.rs:170-330`: **`NoticeGate` and `Notice` are dead code.** Commit `fe5fc6a`
    ("Unify discovery notifications...", 2026-10-26) removed the only caller (`explorer_overlay.rs`); since then the
    gate runs only in its own four tests. It is a Rust implementation of Explorer opportunity alerts (thresholds,
    deduplication, scope reset), so it overlaps the alert-rule work under decision D4 (findings 54, 69). It also holds
    the last Clippy warning (8 arguments). Fix: delete it with its tests (history keeps it), unless the D4 work will
    build on it. Labels: `dead-code`, `duplication`. Severity: low.
    **Status: resolved.** The same commit had also orphaned `cartographic_value`, `placement`, `OverlaySettings` and
    `ValueEstimate`; all were deleted with their tests. `explorer_notices.rs` now holds only `organic_base_value`
    (used by `hud_exobiology.rs`) and one test; the module name no longer fits and can be revisited with finding 58.
    This also removes the Rust half of the cartographic-value duplication in finding 65.

85. `src-tauri/src/lib.rs`, `tactical_hud.rs`, `hud_telemetry.rs`, `snapshot_stream.rs`: **Desktop-only code is
    compiled into the non-desktop build.** With `--no-default-features` (the CI test configuration) the compiler
    reports 15 items as never used: the HUD protocol, presentation and capability tables, and the snapshot stream,
    whose only callers sit in `#[cfg(feature = "desktop")]` modules. Fix: gate those items (or their modules) on the
    `desktop` feature, keeping their unit tests under the same gate. Labels: `tooling`, `design`. Severity: low.
    **Status: done** (group 1 after step 5). The snapshot stream module, the native HUD wire protocol
    (`tactical_hud`: protocol constants, `Presentation`, `Card`), the HUD capability table and `HISTORY_PREF` are
    compiled only with `desktop`; `notify` is now a `desktop`-only dependency. With the modules private (finding 19),
    most features are reachable only through desktop commands, so the non-desktop build allows dead code at the crate
    root (with a `// WHY:`); the desktop build, which ships and which CI lints, keeps full checking. Both
    configurations now pass Clippy with `-D warnings`.

86. `package-lock.json` (`vitest` 4.1.x, `@vitest/mocker` <= 4.1.11): **`npm audit` reports two moderate advisories in
    the test runner** (GHSA-qxg6-89mg-rqv8, code injection through unauthenticated manual mock registration;
    GHSA-xp26-3454-mjgp, Windows backslash traversal in the mock redirect allowlist). Both are in a development
    dependency and only matter while Vitest's server runs. Nothing runs `npm audit` or `cargo audit` routinely.
    Fix: update Vitest (`npm audit fix`), re-run the suite, and add a dependency audit step to `checks.yml`.
    Labels: `security`, `tooling`. Severity: low.
    **Status: done for npm** (group 1 after step 5). Vitest was updated in step 1 and `npm audit` reports no
    vulnerabilities; `checks.yml` now runs `npm audit --audit-level=moderate` in the front-end job. A `cargo audit`
    step needs `cargo-audit` installed in CI (compiled each run, or a third-party install action): left for the
    maintainer to choose.

87. `src-tauri/src/ai_tools.rs` (`search_catalog`): **The AI catalog search never leaves out pre-engineered modules.**
    It filters on `preEngineered` being `true`, but in `data/catalog.json` that field is an object (29 modules) or
    absent, so the filter never applies and engineer reward modules, which no station sells, are offered to the
    model. The provider search already treats any `preEngineered` value as excluded. Found while typing the catalog
    (finding 15); kept unchanged there so that step stays behaviour-preserving. Fix: test
    `m.pre_engineered.is_some()`, as `providers::outfitting_module` does. A related quirk: the search matches the
    query against the JSON form of name and symbol (with quotes). Labels: `logic`. Severity: low.

88. `src/lib/navigation-plan.ts:127` (and `builder.ts:116`, `EngineeringWorkbench.tsx`, `MaterialDetails.tsx`,
    `Commodities.tsx`): **Records the backend stores get their ids from the front end (`crypto.randomUUID()`).** The
    backend accepts whatever id it is sent, and tests cannot predict the ids, which is why finding 80 used test
    vectors rather than canned responses. Possible improvement, tabled by the maintainer (2026-12-01): let the backend
    assign ids when it first saves a route, build or goal and return them; this may not need a new dependency.
    Labels: `design`, `testing`. Severity: low.

## Linux parity (not part of the refactoring)

Recorded 2026-12-01 for a later product decision by the maintainer. None of this blocks the refactoring steps. Already
working on both systems: the journal folder (Linux looks under Proton and every Steam library), credential storage
(`keyring`, Secret Service on Linux) and the native Tactical HUD helper (X11 build tested in CI).

| # | Feature | Windows-only part now | Linux path | Shape |
| --- | --- | --- | --- | --- |
| L1 | Navigation hotkeys and clipboard (`navigation_hotkeys.rs`) | Win32 `RegisterHotKey`, `SetClipboardData` in `unsafe` code | Tauri `global-shortcut` and `clipboard-manager` plugins on both systems | One shared version, less `unsafe`. Global hotkeys work under X11 only, not Wayland |
| L2 | Voice: system voices (`speech_windows.rs`) | SAPI | speech-dispatcher, for example through the `tts` crate | One interface, per-system engines. See the voice note below |
| L3 | Voice: Kokoro offline voices (`speech_local.rs`, `voice_library.rs`) | `sherpa-onnx-offline-tts.exe`, playback through SAPI | sherpa-onnx Linux builds of the same model; playback through a cross-platform audio crate such as `rodio`; Linux entries in the download list | Mostly shared. See the voice note below |
| L4 | Explorer overlay follows the game window (`explorer_overlay.rs`) | `EnumWindows`, process image name, foreground window, WinEvent hook | X11 (the game runs as an X11 window under Proton) via `x11rb`; on Wayland other windows' positions are not available, so fall back to a user-chosen monitor and position | Per-system implementations behind one interface |
| L5 | Web view crash recovery (`renderer_recovery.rs`) | WebView2 renderer-exit hook | WebKitGTK "web process terminated" signal, reached through Tauri's `with_webview` | Per-system implementations, shared recovery budget |
| L6 | Voice storage checks (`voice_library.rs`) | rejects reparse points and UNC paths | a link check through `symlink_metadata` works on both systems | One shared version |
| L7 | Hidden child processes (`creation_flags`) | `CREATE_NO_WINDOW`, `BELOW_NORMAL_PRIORITY_CLASS` | not needed (no console windows); lower priority via `nice` is optional | Stays Windows-only |
| L8 | Playwright UI tests (`playwright.config.ts`) (**done** in refactoring step 2) | `channel: 'msedge'` | bundled Chromium; also unblocks Playwright in CI (finding 73) | One shared configuration |
| L9 | Native smoke scripts (`scripts/*-smoke.mjs`) | Windows `.exe` paths and `msedgedriver` | `tauri-driver` on Linux uses `WebKitWebDriver`; choose app path and driver per system (finding 79) | One shared set of scripts |

**Voice note (L2, L3).** The voice engine itself is under separate discussion with the maintainer: the SAPI voices
sound poor, and Supertonic 3 is being considered as a replacement. That is its own piece of work, outside this
refactoring. If it goes ahead, it replaces L2 and L3, and the Linux question becomes whether that engine runs there.

**Not possible on Wayland:** following the game window (L4) and global hotkeys through the Tauri plugin (L1).

## Windows runtime checks (for the maintainer)

Compiling and linting the Windows-only code is automatic: `.github/workflows/windows-check.yml` runs Clippy and the
Rust tests on a GitHub Windows runner whenever `src-tauri/` changes. What a compiler cannot check is listed here, to
be confirmed once in a Windows Preview build after each refactoring step that touches it.

| Since | Check | Expected |
| --- | --- | --- |
| Step 2 | After starting the Preview, open `%LOCALAPPDATA%\com.frameshift.command.preview\logs` | A file `frameshift.<date>.log` with a "FrameShift Command started" line |
| Step 2 | Enable voice, let it speak once, then quit the app | The app closes normally (no hang, no crash dialog) |
| Step 1 | Navigation: turn on hotkeys, press the copy-next-system hotkey, paste somewhere | The next system name is pasted |
| Step 1 | Open a link from Navigation (it opens through `rundll32`) | The browser opens, no console window flashes |
| Step 1 | Start the Tactical HUD | It starts, no console window flashes |
| Step 1 | Explorer overlay with the game running in a window | The overlay follows the game window |
| Step 5 | With no notification showing, move the mouse continuously for a minute and watch the app in Task Manager (finding 41) | CPU stays near idle; before step 5 every mouse move made the overlay scan all windows |
| Step 5 | Trigger a discovery notification while the game runs in a window, then move the game window | The notification appears and follows the game window |
| Step 5 | Start and quit the game with Settings › notification overlay open | "Game detected" updates within about a second |
| Step 5 | With Kokoro voice on, note the delay between an event and speech, and the app's disk reads per announcement in Resource Monitor (finding 50) | A number to decide whether verifying the voice files once per session is worth doing |
