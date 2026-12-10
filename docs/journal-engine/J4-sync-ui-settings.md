# J4 — Synchronization UI and performance settings

## Status and scope

**PASS.** Archive controls and scoped readiness passed the Windows core and browser integration gates. Both timing runs met the J3 live-commit latency limits.

J4 covers synchronization status, history coverage, and user controls for the journal archive. The J3 scheduler still services the live tail before each archive quantum. Its durable cursor, ordered projection, recovery, and alert admission continue to drive the app. [J3 report](J3-priority-live-isolation.md)

The connection bar shows live initialization, connection, idle, or unavailability alongside the independent archive phase. Sync details disclose the source folder, import scope, last successful checks, module readiness, and any archive error. Navigation and Settings stay available while the journal connects or imports. Views use their existing empty states when records are missing.

Current-state rows cover Dashboard, Navigation, and Combat Operations. History rows cover Ships & Builds, Materials, Engineering, Missions, Explorer, Powerplay, and Fleet Carrier. The active profile receives a scoped coverage result once the journal projection has published. A different selected commander or an unpublished projection shows cached data where available. Selected-scope coverage describes the checked journal files and allows for empty module results, earlier imported data, and unavailable records outside those files. When a targeted retry completes, a following folder sweep can confirm full selected-scope coverage.

## Settings contract

Open **Settings → Journal Connection → Journal & Performance**.

| Control | Behavior |
| --- | --- |
| Balanced (default) | Keeps the J3 archive worker’s 2 ms busy polling delay and bounded read and transfer quanta. |
| Eco | Uses a 10 ms busy polling delay and starts optional archive quanta at least 30 ms apart. The current source and live repair keep their priority. |
| Performance | Uses a 1 ms busy polling delay with the same bounded read and transfer quanta. |
| All available history (default) | Checks journal files found under the connected folder, including compatible names whose timestamp cannot be parsed. |
| Last 12 months | Includes files whose filename timestamp falls from the same UTC calendar date 12 months earlier through today, inclusive. The cutoff clamps to the last valid day of a shorter month. |
| Last 30 days | Includes files dated today and the previous 29 UTC calendar days, inclusive. |
| Current session | Follows the latest journal and includes earlier parts with the same recognized filename timestamp. A session crossing the cutoff retains that same-timestamp context in the dated scopes. Unrecognized timestamps limit session pairing and date selection. |
| Pause and resume | Pauses optional archive work at a safe boundary. Resumes from the same in-process iterator or the durable file checkpoint after reconnect. The live tail, rotation scouting, and repairs required by live state remain scheduled. |
| Resume archive automatically (default on) | Controls whether a new connection starts archive work immediately. A manual pause persists separately across reconnect and restart. Turning automatic resume off affects the next connection. |
| Retry archive errors | Retries the failed files when the worker retained their paths. A sweep-level failure or a larger failed set starts a scoped verification from existing checkpoints. The error stays visible through the retry. |

Scope changes apply to future archive reads. The existing journal store retains already committed history and live bootstrap context. Files with earlier dependencies outside the allowed window can contribute through the existing cache. Current-session context follows recognized journal filename parts. The cross-platform journal session signal represents recorded activity. Manual archive pause is available during play.

The typed `get_journal_settings` and `update_journal_settings` commands use the existing preferences lane and the `journal_archive_v1` key. The worker sees saved policy after the existing SQLite preferences store acknowledges it. Archive progress confirms when the worker applies pause or resume. An unsuccessful save keeps the prior setting and shows an inline error. Preference controls are available in the desktop app.

## Progress and performance

Discovery counts journal files encountered by the job. Examination counts scoped archive candidates actually checked, including failed candidates. The live tail has its own check and is outside that archive count. Retry jobs identify the narrower retry set. Committed bytes come from durable cursor advancement, including complete records accepted into a staged generation or quarantined by validation. An unfinished line contributes bytes only when a later commit advances across it. Throughput divides committed bytes by active job time through the most recent commit, excluding paused time. Reopening an already indexed archive can complete with zero newly committed bytes.

The renderer receives the initial connection state and subsequent changes on the J1–J3 snapshot stream. The worker samples the archive fields at 350 ms intervals independently of live publications. Unchanged samples use the prior receipt, and ordinary repeated verification leaves the previous receipt visible until it finds changes. The test simulated 10,000 progress samples and 200 live publications over 10 seconds. It emitted 29 archive patches, about 2.9 per second, ranging from 165 to 701 bytes in the fixture. The archive patches contained connection fields, and live-only patches carried no new archive telemetry. The disclosure announces phase changes politely and leaves counters outside the live region. [Publication regression](../../src-tauri/src/desktop.rs)

The Windows x64 release timing probe processed 55,296 historical records in 144 files during 240 synthetic live appends per run. Its endpoint is the commit of a complete appended record, including one lower-priority quantum already selected. OS notification, renderer delivery, and audio delivery are outside the measurement. The first run overlapped other checks on the host. The second ran after the builds and browser checks finished. [Probe source](../../src-tauri/src/journal_scheduler/tests.rs) · [Second-run timing receipt](J4-live-measurements.json)

| Concurrent work | Samples per run | First p95 | First p99 | Second p95 | Second p99 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Archive intake | 60 | 29.5 ms | 41.4 ms | 17.6 ms | 24.7 ms |
| Ordered replay | 60 | 4.1 ms | 23.0 ms | 5.1 ms | 7.2 ms |
| Shadow copy | 60 | 15.9 ms | 22.4 ms | 10.3 ms | 12.5 ms |
| Live suffix reconciliation | 60 | 349.3 ms | 387.8 ms | 180.8 ms | 196.6 ms |

The J3 core limits are p95 ≤ 500 ms and p99 ≤ 2 s. The browser test drove 36 rapid archive snapshots with up to 40,035 discovered files and used the keyboard to navigate to Settings while updates arrived. A separate stream test recovered from a missing delta while keeping a large existing body index shared across 200 live deltas.

## Verification

The Rust suite covers manual pause, live append during pause, cursor retention across resume and reopen, automatic resume disabled on reconnect, UTC and month-end boundaries, earlier same-session file parts, scope changes preserving stored data, unfinished records, a targeted retry, and preferences stored alongside an unrelated existing key. J3’s archive failure and checkpoint restart regressions still run. The browser scenarios cover initializing, live connected, idle and unavailable, discovering, importing, applying, paused, partial, completed, failed and retrying. They also cover missing denominators, changing discovery counts, a rejected save, persistence across reload, and keyboard navigation. At 820 px in German, the status stayed within the viewport and used localized number formatting.

| Command | Result |
| --- | --- |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib -j 4 --quiet` | 479 passed, 14 ignored. |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib journal_settings_tests::archive_frames_are_coalesced_independently_of_live_snapshots -- --nocapture` | Passed. 29 archive frames in 10 simulated seconds. |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib measure_live_commit_latency_during_backfill -- --ignored --nocapture` | Both runs passed, with 240 synthetic latency observations each. |
| `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run i18n:validate` | TypeScript, ESLint, and all six catalogues verified. |
| `npm.cmd test` | 4,521 tests passed across 123 files. |
| `node node_modules/@playwright/test/cli.js test tests/ui/journal-sync.spec.ts tests/ui/nonblocking-startup.spec.ts tests/ui/snapshot-stream.spec.ts --workers=1` | Seven Windows Edge tests passed with the fixture server started separately. |
| `npm.cmd run build:preview` | Preview frontend built. Vite reported existing configuration and chunk-size warnings. |
| `cargo build --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --bin frameshift-command -j 4` | Windows x64 MSVC release build passed. |
| `cargo clippy --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --bin frameshift-command -- -D warnings -A clippy::nonminimal_bool` | Passed with the existing `nonminimal_bool` exceptions. |
| `rustfmt --edition 2021 --check --config skip_children=true` on changed Rust files | Passed. Bindings also matched the Rust test exports. |
| `wsl.exe --list --quiet` | The Windows host has no WSL installation. |

Screenshots use a synthetic commander and journal folder. [Expanded sync details](evidence/j4-sync-details.png) · [Paused archive settings](evidence/j4-performance-settings.png)

## Migration and rollback

J4 adds a preference value to the current schema. Existing installs without the key use Balanced, All available history, and automatic resume. A missing or unreadable value falls back to those defaults. Rolling back to a J3 build leaves the new preference unused and its existing journal checkpoints reusable. The J3 report covers the separate schema 008 rollback to earlier builds. [J3 migration and rollback](J3-priority-live-isolation.md#migration-and-rollback)

## Changed files

- `src-tauri/src/journal_scheduler.rs` and `src-tauri/src/journal_scheduler/settings.rs` define archive policy, scoped jobs, progress, and retry. Core checkpoint accounting lives in `src-tauri/src/journal.rs`.
- `src-tauri/src/desktop.rs`, `desktop_startup.rs`, and `db.rs` connect typed commands, preferences, and the existing snapshot stream. `src/lib/generated` contains the regenerated command, settings, progress, and connection bindings.
- `src/App.tsx`, `src/components/Settings.tsx`, `JournalSyncStatus.tsx`, `JournalPerformanceSettings.tsx`, and `journal-sync.css` integrate status and controls into the shell. The six `navigation.json` and `settings.json` catalogues contain the localized strings.
- `src-tauri/src/journal_scheduler/tests.rs`, `tests/ui/journal-sync.spec.ts`, and `tests/ui/nonblocking-startup.spec.ts` exercise the changed behavior. Publication and preferences checks also live in `src-tauri/src/desktop.rs`.

## Limitations and J5 handoff

The browser evidence uses simulated IPC. Native Windows WebView2 interaction, native Linux execution, and audible delivery remain outside the verified J4 matrix. The previous attempt to attach to the native Windows WebView2 debugger from the disposable environment timed out. [Earlier Windows probe](J2-incremental-indexing.md#commands-and-results)

Archive timing depends on filesystem latency, individual record size, and the SQLite projection cutover. Eco pacing applies to worker quanta. The private projection builder uses the existing J3 replay and can use CPU while it runs. The latest journal-session boundary provides useful live status and may be stale after an abrupt game exit. A process-based automatic pause would need validated game detection across platforms.

J5 can use the typed readiness and job telemetry to verify actual packaged behavior and release targets. Keep the 350 ms archive publication policy independent of live events and retain the J3 generation barrier when adding recovery diagnostics.
