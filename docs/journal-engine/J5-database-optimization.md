# J5 — Database and historical processing optimization

## Scope and baseline

**PASS.** The dominant multi-year intake stage improved 30.2% and the live commit gate passed. Whole-import time improved 15.1% against the suggested 30% target. The large single-file runs still took longer end to end. The Windows core and browser integration suites passed.

J5 builds on the verified J4 scheduler and its independent live and archive status. The comparison uses the J4 working tree as the baseline and the same release-mode scheduler harness for J5. Work ran on the local `2.0.0` development branch. [J0 baseline](J0-audit-and-baseline.md) · [J1 startup](J1-nonblocking-startup.md) · [J2 recovery](J2-incremental-indexing.md) · [J3 live isolation](J3-priority-live-isolation.md) · [J4 settings](J4-sync-ui-settings.md)

The Windows x64 probe uses 55,296 historical records in 144 files across roughly three years and a single 98,304-record file. Each run also admits 24 live records during replay, shadow copying, and reconciliation. The harness verifies the stored and reduced record counts, reopens the same database, checks that warm archive verification commits zero new bytes, then measures another 20 live appends. Balanced multi-year has three repetitions per build. The single-file, Eco, Performance, and constrained cases have one each. The constrained case uses Eco with a 512 KiB SQLite cache target on the writer and deliberately pauses and resumes archive intake. The journals and databases are disposable.

The timing endpoint is core publication. The harness runs the scheduler directly, models its resource delays, and invokes the tail more often than the desktop timer. The first-archive timer includes database open and the stage breakdown starts after it. Warm means reopening the existing database on the same host. The benchmark controls the workload and build while leaving the OS file cache under normal management. Process CPU and peak working set sampled every 50 ms cover the whole probe, including fixture construction and the query and snapshot samples. Journal I/O counters measure logical reads. File sizes measure SQLite allocation and WAL sidecar size. [Benchmark source](../../src-tauri/src/journal_scheduler/benchmark.rs) · [Windows sampler](measure-j5-windows.ps1) · [J4 baseline receipt](J5-before.json)

Baseline rank for the multi-year case:

1. **Archive intake.** Median 2.82 s, including 1.52 s in SQLite commit work across 288 transactions. About 1.3 s covered the journal reads, parsing and validation, directory work, and scheduling delay together. The probe records event body and fingerprint reads separately. Managed writer acquisition was effectively immediate in this direct harness.
2. **Shadow copy and ordered replay.** Median 2.16 s to transfer the shadow slot and 2.12 s for ordered replay. Transfer includes destination index maintenance. Replay previously held a single canonical WAL read transaction while parsing and reducing all records.
3. **Live suffix reconciliation.** Median 1.86 s for the phase. The append-only p95 was about 175 ms after import. A jump changes shared maps and the old persistence diff serialized old and new values even for entries that stayed equal.
4. **History and IPC.** Opening the first 30 Explorer rows originally read every observation, took about 32 ms at p95 including response serialization, and sent about 4.1 MB. The initial full snapshot was about 9.9 MB on this fixture and already transferred through the existing chunk and revision protocol. The large snapshot remains a separate cost.

## Changes and tradeoffs

- **Bounded archive batches.** Balanced can admit 384 records or 256 KiB for a small file. Performance can admit 512 or 384 KiB. Both use a 12 ms parse budget. Eco uses 256, 128 KiB, and 8 ms with the existing 30 ms pacing between optional quanta. Files of at least 4 MiB use an upper cap of 256 records and 128 KiB across profiles. These limits apply at a record boundary. A single record, SQLite work, or an OS call can extend a slice. The live tail and required current repair retain their existing budgets and priority. The first tuning run with wider single-file batches took 24.5 s, with a 68.2 ms transaction p95 and a 1.46 s maximum, versus 16.5 s and 15.9 ms p95 on J4. That result led to retaining the earlier cap for large files.
- **Prepared statements and typed projection diffs.** Cached writes serve projection rows, Powerplay indexes, and shadow-copy reads. The persistence diff compares existing typed values and serializes only changed entries. Explorer's in-memory deduplication set shares unchanged allocations across snapshots. Event ordering and source identity stay with the existing reducer and durable cursor.
- **Short WAL reads.** The ordered worker pins a generation and rowid ceiling, then reads in source, byte, and digest order. Each page ends at 256 rows or about 512 KiB of record data. An individual record can cross that byte boundary. The reader releases its transaction before reduction and stage writes. A generation change discards the private build. Live appends above the rowid ceiling go through the existing suffix reconciler and atomic shadow publication.
- **History paging.** Explorer looks up one 30-row page, with display fields, category choices, and an exact filtered count. The read uses a read-only connection and its own bounded lane so it releases the live state mutex before the query. The query still scans the commander's matching records to produce category choices and honor the existing Unicode search. An explicit CSV export requests the complete observation set and applies the same filters. Powerplay already has a paginated command.
- **Local diagnostics.** A throttled structured log reports archive throughput, notification queue depth and overflow, transaction count and duration, writer acquisition delay, and remaining bytes at the most recently observed archive file checkpoint. It carries numeric data and enumerated job state. Logging stays local. The UI continues to receive the existing coalesced connection status.

## Matched results

The Balanced multi-year import fell 15.1% from 9.03 s to 7.66 s median. Its dominant intake stage fell 30.2% from 2.82 s to 1.97 s. Full-import throughput rose from roughly 6,123 to 7,215 historical records per second. SQLite archive commits fell from 288 to 144 and their aggregate time fell from 1.52 s to 1.07 s. The full-import range was 8.90–10.57 s for J4 and 7.64–8.23 s for J5 across the three runs. [After receipt](J5-after.json)

The table gives elapsed seconds for the full import and milliseconds for live commit timing. Each multi-year cell is the median across three runs. Each mode cell is one observation of the listed scenario.

| Corpus and resource mode | Full import J4 → J5 | Live p95 during import J4 → J5 | Live p99 during import J4 → J5 | Appended live p95 after import J4 → J5 |
| --- | ---: | ---: | ---: | ---: |
| Multi-year Balanced | 9.03 → 7.66 s | 196.0 → 158.1 ms | 228.7 → 176.1 ms | 175.4 → 140.7 ms |
| Single large file Balanced | 16.51 → 18.42 s | 333.6 → 261.0 ms | 362.3 → 283.2 ms | 326.3 → 261.3 ms |
| Multi-year Eco | 27.36 → 29.44 s | 189.3 → 154.9 ms | 207.4 → 170.5 ms | 170.3 → 131.0 ms |
| Multi-year Performance | 9.14 → 7.24 s | 260.5 → 152.2 ms | 401.3 → 173.6 ms | 183.5 → 137.9 ms |
| Multi-year Eco, 512 KiB cache and pause/resume | 27.52 → 27.26 s | 191.6 → 177.8 ms | 210.2 → 185.7 ms | 172.5 → 136.5 ms |

| Corpus and resource mode | Sampled process CPU J4 → J5 | Peak working set J4 → J5 | Database J4 → J5 | Peak WAL J4 → J5 |
| --- | ---: | ---: | ---: | ---: |
| Multi-year Balanced | 9.78 → 8.28 s | 307.6 → 303.0 MiB | 86.65 → 87.40 MiB | 5.61 → 6.57 MiB |
| Single large file Balanced | 19.30 → 20.38 s | 520.7 → 522.6 MiB | 153.95 → 154.90 MiB | 7.39 → 8.51 MiB |
| Multi-year Eco | 10.03 → 8.67 s | 307.9 → 307.7 MiB | 86.66 → 87.36 MiB | 6.09 → 6.85 MiB |
| Multi-year Performance | 9.56 → 8.11 s | 307.6 → 307.3 MiB | 86.66 → 87.36 MiB | 5.61 → 6.54 MiB |
| Multi-year Eco, 512 KiB cache and pause/resume | 10.11 → 9.14 s | 302.7 → 308.0 MiB | 86.62 → 87.40 MiB | 5.41 → 6.88 MiB |

For multi-year Balanced, fresh storage open was 87.6 → 87.5 ms and live readiness was 105.7 → 105.5 ms. Warm open was 227.9 → 226.6 ms and unchanged archive verification was 81.6 → 78.9 ms. The full historical files kept the same committed byte count. Their measured body reads fell from 21,126,784 to 20,868,294 bytes, and fingerprint reads fell from 552,960 to 184,320 bytes. The archive transaction p95 rose from 16.2 to 19.9 ms with the wider batch. The run's history query and serialization p95 fell from 31.7 to 22.2 ms, and the Explorer response fell from 4,084,140 to 6,156 bytes. This receipt includes SQLite reads and response serialization. Edge separately verified pagination and export behavior.

The repeat single-file comparison was 18.78 s on J4 and 20.78 s on J5. With the smaller batch cap restored, both J5 single-file runs returned to about 16 ms p95 archive transactions and improved measured live p95. The first matched Eco observation included a 1.77 s archive transaction, with a transaction p99 of 19.9 ms. A repeat J5 Eco run finished in 27.10 s with a 21.3 ms maximum transaction. Durable writes can still encounter storage outliers despite the per-quantum budget. [Single-file recheck](J5-single-recheck.json) · [Eco recheck](J5-eco-recheck.json)

The dedicated J3 latency probe admitted 240 synthetic live appends. Its p95/p99 in milliseconds was 21.9/23.2 for intake, 3.3/16.2 for ordered replay, 7.2/15.7 for shadow copying, and 158.3/174.0 for suffix reconciliation. Every phase fit the J3 core targets of 500 ms p95 and 2 s p99. [Dedicated live timing receipt](J5-live-measurements.json)

## Query plans and storage

The J4 Explorer plan uses `(commander,kind,timestamp)` and creates a temporary B-tree for the ID tie-breaker. A disposable SQLite 3.53.3 trial with 12,288 observations at the same timestamp measured 21.4 ms median with that plan and 5.2 ms with `(commander,kind,timestamp DESC,id ASC)`. The temporary index added 326 pages in that trial. Migration 009 replaces the two timestamp indexes, covering the active and shadow tables and keeping the index count fixed. The native migration regression verifies the plan has no temporary B-tree after an earlier table swap. The ordered replay plan uses the existing journal primary key for keyset traversal and the digest index for legacy deduplication. [Index migration](../../src-tauri/migrations/009_explorer_history_order.sql) · [Replay SQL](../../src-tauri/src/db/journal_projection.rs)

The measured database uses WAL and SQLite synchronous level 2 (FULL). J5 leaves the automatic checkpoint policy in place. Optional archive writes return to the supervisor after a 50 ms busy interval waiting for the SQLite writer lock and remain recoverable from the durable cursor. The canonical connection restores its regular five-second setting after each optional operation. Preferences use their existing connection and timeout. Read-only Explorer queries get 250 ms to acquire SQLite access. These waits retain SQLite durability policy. The probe measures WAL size during import. All seven J5 matrix runs checkpointed the eight remaining frames at their final passive checkpoint. WAL requires suitable filesystem locking and sidecar support. An unsuitable filesystem can reject the mode or serialize access under SQLite's rollback journaling behavior. The verified configuration is a local Windows volume. Regular startup performs its existing health and migration checks. Full database compaction is outside the startup path.

## Migration and rollback

The migration changes two derived indexes in one transaction. It creates and verifies a `.pre-j5.sqlite3` version-8 backup for an existing database before applying the index change. The verified file includes prior history, preferences, checkpoints, and saved data. Fresh databases start at the current schema. A supported migration failure leaves the prior indexes and version marker intact.

To roll back to J4, close the app and preserve the version-9 database with its SQLite sidecars as a set. Use a copy of the verified version-8 backup with the older build. That build can catch up from the existing journal files. Preferences or other database changes made after the backup remain in the preserved version-9 database. [J3 rollback context](J3-priority-live-isolation.md#migration-and-rollback)

## Verification

The regression suite covers reference projection parity, archive silence, interruption during inactive-slot copy, v8 migration with swapped tables, unchanged preferences, external SQLite writer contention, and `SQLITE_FULL` recovery through the existing Retry action. The dedicated paging test compares sorted or filtered results to the full history and includes Unicode search. An actual forced-process-exit probe interrupted the Rust scheduler mid-import. On the next open, SQLite passed its integrity check and all 1,537 committed rows matched the newline-delimited byte checkpoints across five files. The Rust restart regression independently verifies resumed projection work from committed data. [Forced-exit probe](check-j5-crash.mjs)

| Command | Result |
| --- | --- |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib -j 4 --quiet` | 487 passed. The 15 ignored tests include local probes. |
| `powershell.exe -NoProfile -ExecutionPolicy Bypass -File docs/journal-engine/measure-j5-windows.ps1 -TestBinary $testBinary -Receipt $receipt` | Captures one build's matched matrix. The before binary contains the J4 runtime and the J5 measurement hooks. |
| `& $testBinary --ignored --exact journal_scheduler::tests::measure_live_commit_latency_during_backfill --nocapture` | Dedicated release latency run passed with 240 samples. |
| `node docs/journal-engine/check-j5-crash.mjs $testBinary` | Process interruption preserved SQLite health and exact committed checkpoints. |
| `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run i18n:validate` | Passed. Zero catalogue validation issues. |
| `npm.cmd test` | 4,521 tests passed across 123 files. |
| `node node_modules/@playwright/test/cli.js test tests/ui/explorer-history-page.spec.ts tests/ui/explorer.spec.ts tests/ui/explorer-simple.spec.ts tests/ui/explorer-route-knowledge.spec.ts tests/ui/journal-sync.spec.ts tests/ui/nonblocking-startup.spec.ts tests/ui/snapshot-stream.spec.ts --workers=1` | 35 Windows Edge tests passed with the fixture server started separately. |
| `npm.cmd run build:preview` | Passed with the existing Vite chunk-size and config-loader warnings. |
| `cargo build --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --bin frameshift-command -j 4` | Windows x64 MSVC release build passed. |
| `cargo clippy --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --bin frameshift-command -- -D warnings -A clippy::nonminimal_bool` | Passed with the inherited `nonminimal_bool` exceptions. |
| `rustfmt --edition 2021 --check --config skip_children=true`, Prettier on the edited frontend files, and `git diff --check` | Passed. The generated IPC bindings matched the Rust test exports. |
| `wsl.exe --list --quiet` | WSL is unavailable on the Windows host. |

## Changed files

- `src-tauri/src/db.rs`, `src-tauri/src/db/journal_projection.rs`, `src-tauri/src/db/journal_write.rs`, and the new `009_explorer_history_order.sql` cover ordered paging, prepared writes, diffing, migration, and recovery verification.
- `src-tauri/src/journal.rs`, `src-tauri/src/journal_scheduler.rs`, and `src-tauri/src/journal_scheduler/settings.rs` own archive quanta, busy policy, and measurements. Explorer’s shared deduplication set is in `src-tauri/src/explorer.rs`.
- `src-tauri/src/db/explorer_history.rs`, `src-tauri/src/desktop.rs`, `src-tauri/src/desktop_startup.rs`, and the generated IPC bindings implement the history endpoint and separate lane.
- `src/components/explorer/ExplorerHistory.tsx`, `src/lib/explorer-workspace.ts`, and `src/lib/preview-backend.ts` use the paginated path while retaining filtered export. `tests/explorer-fixture.mjs` and `tests/ui/explorer-history-page.spec.ts` exercise it through the app.
- The Rust scheduler and SQLite module tests cover contention, simulated disk-full handling, migration, rollback, and logical parity. The benchmark, forced-exit probe, and measurement receipts are under the existing journal-engine documentation.
- `ARCHITECTURE.md` records the ordered read pages, bounded quanta, and separate history lane.

## Limitations and J6 handoff

The fixture main-window snapshot still includes substantial projection data. The history page has a bounded response, while an explicit full export and the count and category scan still scale with observations. Core timing excludes native WebView rendering and audible delivery. Native Windows WebView2 interaction and Linux execution remain unverified. The constrained case applies its memory target to SQLite's cache and tests pause and resume. SQLite page quota tests exercise recovery through `SQLITE_FULL` on a disposable database.

J6 can use the benchmark receipts and structured local metrics for packaged cold and warm starts, live-to-render latency and shutdown on Windows and Linux. Preserve the rowid ceiling, generation revision, and atomic projection handoff together when extending the pipeline.
