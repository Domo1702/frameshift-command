# J3 — Priority scheduling and live isolation

## Scope and gate

J3 builds on the verified J2 SQLite manifest and file generation contract in the local `2.0.0` working tree at `908ba7c`. Production uses the existing journal worker and one canonical event store. All verification uses synthetic journals and disposable databases. [J2 report](J2-incremental-indexing.md)

**PASS — live cutover, state isolation and silent historical processing.** The deterministic tests recovered overlap and restart without duplicate records, preserved the active ship and location during backfill, and verified one eligible HUD dispatch after silent bootstrap and archive imports.

## Intake and the cutover

| Priority | Origin | Projection and effect policy |
| --- | --- | --- |
| 1 | Live tail | Apply records in source byte order to the active projection. A complete record can enter transient dispatch after the current file's cut, with verified file identity and fresh game time. |
| 2 | Current session | Reduce the first observed extent of the selected tail and current-session catch-up silently. Records that begin before the cut and complete after it keep this origin. |
| 3 | Recent catch-up | Verify the next four journal files by journal date and part, then store missing records without changing the active projection. |
| 4 | Archive | Stream the rest of the directory, committing records, rejection diagnostics, and the checkpoint with a durable projection revision. |
| Repair | Rebuild | Reconcile changed generations and restore the active context from canonical rows when switching to a previously indexed root. Rebuilt observations are silent. |

The worker registers notify before discovery. It polls the selected tail every 125 ms and watches directory metadata for rotation on both platforms. Notifications accelerate discovery and wake the tail. Overflow, lost notifications, and unavailable notify registration are repaired through directory reconciliation and durable checkpoints. Archive enumeration can discover a new tail. It reserves that file for current-session intake before an archive slice can capture its prefix. [Scheduler](../../src-tauri/src/journal_scheduler.rs) · [Desktop driver](../../src-tauri/src/desktop.rs)

Each selected file has a native identity and an observed byte extent. The parser advances J2's generation cursor only through complete lines. A new file or a file observed after replacement gets a new cut. The first observed prefix at startup, reconnect or rotation is silent, including gameplay that happens before the new file is first observed. A record after the cut must have a timestamp within the live freshness window of two minutes past to ten seconds future, subject to the existing game clock and alert rules. A fallback source without a verifiable native identity is ingested silently. Delayed or offline gameplay still updates the durable journal.

The notify channel holds 128 hints, directory discovery consumes up to 64 entries per turn, and the scheduler retains at most five recent paths and one in-progress archive path. Archive slices yield after 256 records, 128 KiB, or roughly 12 ms at a complete record boundary. A completed live quantum reaches publication before the next lower-priority quantum. Each loop gives archive work one quantum under sustained live load. Saturation coalesces hints into discovery work. Source files and checkpoints remain the authority for pending records.

## Projections and effects

- Current ship, location, active commander, session context, navigation telemetry and independently verified companion observations come from the live projection. Only the selected tail enters that reducer while backfill is running. The bootstrap can start with partial context and can carry last-known evidence from the saved projection under the existing reducer rules. The ordered projection fills history-dependent totals, inventory, mission and operation history, Explorer data, and Powerplay records. Commander and game-mode isolation follows the existing reducer.
- The shadow worker replays one consistent SQLite read snapshot in canonical source, position and digest order. Byte order breaks equal event times. It excludes synthetic transient effects and reuses the established state reducer and index builders. There is one projector permit per process. While replay runs, the live writer retains its active projection. [Projection builder](../../src-tauri/src/db/journal_projection.rs)
- The scheduler copies the shadow tables in slices of up to 96 rows. Once the copy is complete, it catches up committed live rows in slices of up to 32. The publication transaction verifies the history revision, manual-control revision and live watermark, preserves the authoritative live context, and swaps the projection and derived indexes together. A historical change invalidates a stale shadow. A current-generation replacement uses the rebuilt active context. Pending replacements invalidate displaced route evidence before publication. [Journal writes](../../src-tauri/src/db/journal_write.rs)
- Event origin and the J2 generation-and-position identity are durable. The intake boundary classifies evidence as historical for bootstrap, catch-up and rebuild. The HUD selects current-session rows and applies its existing age and replay guards. Existing Supertonic and overlay rules consume admitted effects. On restart the initial cut is silent, so a crash after a durable event commit can omit an undelivered cue. External effect delivery is ephemeral. [HUD admission](../../src-tauri/src/hud_telemetry.rs)
- The connection snapshot reports live readiness separately from the archive's discovery, indexing, reconciliation, ready and degraded states. A failed historical file leaves live intake available and is retried during reconciliation. History-backed views remain partial while archive coverage is pending or degraded.

| Area | Coverage while backfill runs |
| --- | --- |
| Dashboard, navigation and HUD | Current-session commander, ship, location and telemetry use the selected tail and matching companion files. Earlier rows can fill historical records at publication. |
| Fleet, outfitting, missions, engineering and inventory | Current-session reports and deltas update immediately. Older holdings, route evidence and operation totals can be partial before the ordered pass. |
| Explorer, Exobiology and Powerplay | Current observations and existing persisted indexes remain available. Ordered history, sales and Powerplay records switch together at the projection barrier. |
| Combat, mining and other operational alerts | Live rules use current evidence. Persistent session totals and reports are reconciled chronologically. |

The scheduler is cooperative. A blocking filesystem call, a large single record, SQLite scheduling and sync, replacement promotion, or serialization of existing large projection maps can extend a slice. Shadow replay pins its WAL read snapshot until ordered reduction ends. The second projection slot keeps the previous baseline until reused. These disk and memory costs depend on the retained archive.

## Migration and rollback

Migration 008 adds event origins, durable archive projection work and the second projection slot. Existing rows retain compatible provenance. Upgrading a v7 file-backed database verifies a `.pre-j3.sqlite3` backup before migration. The existing journal store, preferences and saved builds carry forward. Interrupted copy work only affects the inactive slot. The next worker rebuilds it from committed journal rows before publishing. To return to a v7 build, use a copy of the pre-J3 backup with the app closed and the v8 database and its SQLite sidecars moved aside together. [Schema 008](../../src-tauri/migrations/008_journal_scheduling.sql)

## Verification

Focused Rust tests cover a line crossing the startup cut, duplicate hints, an archive iterator discovering rotation before the watcher, polling after lost hints, an archive read failure, restarts during archive intake and after a partial shadow copy, a warm switch between known roots, equal timestamps, two commanders, a stale system and ship, and a live append during shadow transfer. The replay result matches the clean import's record count, material total and Explorer index coverage. The HUD test checks that archive and startup records enqueue zero live alerts or speech, followed by one alert and one queued line for an eligible tail record. The v7 migration test verified the compatible backup and preserved saved data on a disposable copy. [Scheduler tests](../../src-tauri/src/journal_scheduler/tests.rs) · [HUD tests](../../src-tauri/src/hud_telemetry.rs) · [Migration test](../../src-tauri/src/db/journal_write.rs)

### Live commit latency

The Windows x64 MSVC release probe used 55,296 historical records in 144 files, including 6,912 system jumps. The timer starts at complete-line append and stops after the live commit updates the state. Each sample includes a lower-priority quantum already selected when the line arrives. OS notification, the 125 ms polling interval, renderer and audible delivery are outside the measured interval. [Raw timing receipt](J3-live-measurements.json)

| Concurrent work | Samples | p50 | p95 | p99 |
| --- | ---: | ---: | ---: | ---: |
| Archive intake | 60 | 10.2 ms | 27.8 ms | 41.9 ms |
| Ordered replay | 60 | 4.4 ms | 7.0 ms | 13.6 ms |
| Shadow copy | 60 | 5.0 ms | 6.8 ms | 15.1 ms |
| Live suffix reconciliation | 60 | 96.2 ms | 178.4 ms | 194.2 ms |

Archive intake examined 30 files during the first 60 appends and eventually completed. Every measured phase met the suggested core p95 ≤ 500 ms and p99 ≤ 2 s limits. J0 measured a median of 27.51 s from append to core acceptance under the original shared lock. J0 used a different event mix and timing harness. [J0 baseline](J0-audit-and-baseline.md#baseline-and-reproduction)

### Commands and results

| Command | Result |
| --- | --- |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib -j 4 --quiet` | 469 passed, 14 ignored. The ignored cases include the local timing probe. |
| Release test executable with `--ignored --exact journal_scheduler::tests::measure_live_commit_latency_during_backfill --nocapture` | Windows timing probe passed. |
| `npm.cmd run check`, `npm.cmd run i18n:validate`, `npm.cmd run lint` | Passed. Locale validation found zero issues. |
| `npm.cmd test` | 4,521 passed across 123 files. |
| `npm.cmd run build:preview` | Passed. Vite reported the existing chunk-size and config-loader warnings. |
| `cargo build --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --bin frameshift-command -j 4` | Windows x64 MSVC release build passed. |
| `cargo clippy --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --bin frameshift-command -- -D warnings -A clippy::nonminimal_bool` | Passed with the known `nonminimal_bool` findings allowed. |
| `rustfmt --edition 2021 --check --config skip_children=true` on changed Rust files | Passed. |
| `node node_modules/@playwright/test/cli.js test tests/ui/nonblocking-startup.spec.ts tests/ui/snapshot-stream.spec.ts --workers=1` | Four passed. The fixture server was started and stopped separately. |
| `wsl.exe --list --quiet` | WSL unavailable. Native Linux verification remains open. |

The native Windows renderer and audible Supertonic output were outside this pass. The previous Windows fixture could launch a native process but could not attach to its WebView2 debugger in the isolated account. [Previous native check](J2-incremental-indexing.md#commands-and-results)

## Changed files

- `journal_scheduler.rs`, `journal.rs` and `desktop.rs` own priority, cutover and notification recovery. `db/journal_write.rs`, `db/journal_projection.rs` and migration 008 persist origins and stage ordered reconciliation.
- `hud_telemetry.rs` admits current-session evidence. `App.tsx`, Settings, the generated connection types and the six navigation catalogues expose separate live and archive status.
- The Rust and browser tests exercise the normal commands and reducer boundaries. The archive fixture and raw results record the local performance run.

## J4 handoff

Use the independent live status and archive phase for richer coverage and diagnostics. The existing connection response exposes examined and enumerated file counts plus an archive error. Additional per-module and time-window coverage belongs to the later phase. Keep the generation, byte checkpoint, origin and projection barrier together when extending historical repair.
