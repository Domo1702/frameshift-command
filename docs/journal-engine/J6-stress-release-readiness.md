# J6 — Stress testing, migration and release readiness

## Release gate

**BLOCKED.** The large active-journal case fails the core performance gate. Native desktop acceptance is open on Windows and Linux. The Windows process started in a disposable account. Its WebView2 debugger was unavailable after 120 seconds, and a separate SQLite-only launch timed out waiting for the first archive batch. The local Preview package extracted and uninstalled. Per-user registration still needs verification in an account with registry write access. Linux execution is unavailable on this host.

Measurements were collected on 9 December 2026 on local branch `2.0.0` at base `908ba7c` with the accumulated J0–J5 working-tree changes. The report concerns that working tree and the local combined Preview identity, `com.frameshift.command.preview`. [J0 baseline](J0-audit-and-baseline.md) · [J1 startup](J1-nonblocking-startup.md) · [J2 recovery](J2-incremental-indexing.md) · [J3 priority](J3-priority-live-isolation.md) · [J4 settings](J4-sync-ui-settings.md) · [J5 performance](J5-database-optimization.md)

| Gate | Verdict | Evidence |
| --- | --- | --- |
| Functional core and browser integration | **PASS** | 491 Rust tests, 4,521 Vitest tests and 283 Edge integration tests passed. The stress reference matched and archived input had zero live admissions. |
| Core performance | **FAIL** | The large active file misses the live-readiness and import-throughput targets. |
| Native performance | **BLOCKED** | First paint, usable UI, interaction under load, native append delivery, physical I/O and clean application exit need native measurements. |
| Core migration and rollback | **PASS** | Disposable schema-6, -7, -8, failed migration, backup restore, corrupt and newer-schema cases. |
| Windows NSIS package smoke | **BLOCKED** | Installer file lifecycle and resources passed. Both registry views lacked the Preview uninstall entry during install, and a writable handle to the per-user Software key was denied in the disposable account. |
| Windows native desktop | **BLOCKED** | WebView2 and SQLite-only launch probes timed out. Native HUD helper protocol passed independently. |
| Linux package and desktop | **BLOCKED** | This host has no Linux runner. Edge exercised the Linux fixture paths on Windows. |

## Regression and stress coverage

The mixed generator uses seed `20261208` and dated multipart journals with LF and CRLF, three synthetic commanders, known and unknown event types, mixed file sizes, a late older file, one malformed complete record, an incomplete record crossing the live startup boundary, and repeated watcher hints. The test pauses after a durable archive commit, processes a live append, closes the scheduler and database, reopens with the archive still paused, resumes, and compares against a fresh chronological import. The oracle compares every source, record offset and digest, plus commander selection, ship and system, material counts, known systems and Explorer observation IDs. The input hashes match after import. One complete live record is admitted. Archived records and the startup-cut record produce zero live admissions. The separate HUD suite covers alert and speech eligibility.

| Matrix entry | Evidence |
| --- | --- |
| Clean core open, multi-year startup and warm unchanged re-open | Fresh disposable SQLite files and the J0 corpus re-run. Warm probes assert zero parsed lines and zero archive commits. |
| Append, live during archive, pause and restart | Mixed stress fixture plus scheduler and settings regressions. The fixture verifies a live record while the archive is paused and imports the late file after restart. |
| File rotation, rename, truncate, replacement, interrupted line and duplicates | Indexed-file and scheduler tests verify complete-line framing, file identity, staged replacement and deduplication. Repeated hints and direct recovery model missed notifications. |
| Unavailable paths and read failures | Startup and reconnect UI states are exercised with fixtures. The Windows core test holds an actual exclusive handle on a historical journal and verifies that targeted retry imports it after release while live stays ready. |
| Busy SQLite, disk full and corruption | A second writer holds an actual SQLite lock. A disposable SQLite page limit simulates `SQLITE_FULL`. The unhealthy-file fixture checks bytes after refusal. |
| Process interruption, shadow rebuild and stop | A forced exit after observing a committed batch left 1,921 records in six file generations. SQLite quick check returned ok and every saved byte checkpoint matched the persisted rows. Rust covers restart during inactive-slot work and cancellation. The mixed fixture separately closes and resumes an incomplete import. |
| Existing app views and speech behavior | Rust, Vitest and Edge run the journal-related UI and existing navigation, combat, mining, Explorer, exobiology, Powerplay, settings, overlay and speech contracts. Native audio and physical game overlays remain open. |

The release stress case uses 288 journals from January 2020 through September 2022 and 91,544 valid records. The journals total 58,074,081 bytes. The fixed CI case uses 80 files. The core first reached live-ready in 192 ms, committed the paused-archive live append in 11.3 ms, and finished the mixed import and restart sequence in 16.18 seconds. The core close took 17.9 ms with import pending. The clean oracle took a separate 44.56 seconds. The indexed database reached 150,765,568 bytes with a sampled WAL peak of 6,777,432 bytes. [Mixed stress receipt](J6-mixed-stress.json) · [Fixture and oracle](../../src-tauri/src/journal_scheduler/release_tests.rs)

## Performance and J0 comparison

The Windows runs use the J0 host, Ryzen 7 7700X, 16 logical processors, 33.45 GB RAM, build 26300, an NTFS temporary volume, MSVC release profile and the exact J0-generated journal bytes. Each repetition starts in a separate process with a fresh database. Journal generation primes the cache and the OS cache remains uncontrolled. Warm and append scenarios follow the fresh import within that process. The comparable boundaries are database open, completion of all expected records and reopen with verification. J0 used its synchronous journal scanner. J6 drives the real scheduler quanta directly with Balanced and All available history, waiting for both live readiness and archive completion. This schedules tail checks more often than the desktop's idle polling loop. The CPU and logical I/O counters cover the core sequence after fixture preparation. Logical I/O includes cached transfers and the peak working set covers the process from launch. Physical disk I/O, peak CPU utilization and whole desktop process-tree measurements are unavailable. [J0 raw measurements](J0-baseline-measurements.json)

Each timing cell shows the J0 median followed by the J6 median. The fresh-import range in parentheses covers the three J6 runs.

| Corpus files / records / bytes | Fresh DB open | Fresh full import | Full import records/s | Warm open + verification | Reopen with one append |
| --- | ---: | ---: | ---: | ---: | ---: |
| Empty 0 / 0 / 0 | 77.4 → 88.2 ms | 0.17 → 3.32 ms (3.02–3.43 ms) | — | 2.07 → 2.46 ms | — |
| Small 2 / 256 / 32,378 | 83.2 → 87.7 ms | 16.57 → 54.73 ms (43.75–58.04 ms) | 15,452 → 4,678 | 5.24 → 6.94 ms | 11.54 → 13.21 ms |
| Multi-year 144 / 55,296 / 7,022,160 | 81.2 → 87.7 ms | 26.23 → 13.46 s (13.38–16.00 s) | 2,108 → 4,108 | 403.46 → 512.73 ms | 546.20 → 643.37 ms |
| Single 1 / 98,304 / 12,509,085 | 79.0 → 86.7 ms | 17.17 → 101.95 s (100.95–102.33 s) | 5,724 → 964 | 682.71 → 700.35 ms | 957.64 → 984.40 ms |

| Corpus | CPU time J0 → J6 | Peak working set J0 → J6 | Logical read / write J0 → J6 | SQLite size J0 → J6 | Peak WAL J6 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Empty | 0 → 15.6 ms | 9.8 → 11.1 MiB | 0.26 / 0.49 → 0.48 / 0.82 MB | 0.12 → 0.23 MB | 0.56 MB |
| Small | 46.9 → 78.1 ms | 16.5 → 20.5 MiB | 2.38 / 2.04 → 3.65 / 2.91 MB | 0.69 → 1.04 MB | 1.75 MB |
| Multi-year | 24.33 → 14.27 s | 285 → 245 MiB | 6.08 / 1.91 → 11.87 / 1.04 GB | 107.96 → 113.48 MB | 6.08 MB |
| Single | 18.09 → 92.08 s | 490 → 507 MiB | 15.18 / 1.01 → 30.07 / 7.11 GB | 187.31 → 209.39 MB | 16.34 MB |

The J6 WAL column uses the highest sampled fresh-import size across the three runs. J0 did not record comparable WAL peaks. J6 reparsed zero unchanged lines and read zero unchanged journal body bytes in all 12 warm runs. Its identity checks read 0, 6,400, 369,920 and 3,840 fingerprint bytes per warm run in corpus order. Each nonempty run accepted exactly one appended line and verified the expected total. J6 core scheduler and database close medians were 3.4, 5.5, 50.0 and 96.5 ms, with a 97.3 ms maximum across the four shapes. The larger logical read volumes require follow-up under native process tracing. [J6 matched runs](J6-j0-corpora.json)

The core live latency probe added 60 complete records in each phase while processing a separate 144-file, 55,296-record archive. Each measurement includes the already selected background quantum and ends at the committed live state. J0's separate core contention probe measured a 27.51 s median append-to-visible wait behind the archive mutex across three samples. Its input, lock contention and finish condition differ from the J6 latency probe. [J0 contention runs](J0-baseline-measurements.json) · [J6 live samples](J6-live-measurements.json)

| Background phase | p50 | p95 | p99 and max |
| --- | ---: | ---: | ---: |
| Indexing | 10.63 ms | 22.71 ms | 24.05 ms |
| Ordered replay | 2.94 ms | 3.37 ms | 15.75 ms |
| Shadow transfer | 5.12 ms | 31.93 ms | 61.75 ms |
| Reconciliation tail | 98.46 ms | 158.74 ms | 178.39 ms |

| Acceptance target | Verdict | Result |
| --- | --- | --- |
| Core live readiness ≤ 3 s | **FAIL** | Maximum 92.8 ms empty, 99.8 ms small and 146.5 ms multi-year. The large active file took a median 102.03 s and a maximum 102.42 s. |
| Core latency under backfill p95 ≤ 500 ms and p99 ≤ 2 s | **PASS** | Highest phase p95 158.74 ms and p99 178.39 ms. All samples were also below the J0 1 s maximum. |
| Core throughput ≥ 80% of J0 with history load | **FAIL** | Multi-year passed at 195% of J0. The large active file reached 17%. The small timing also regressed to 30% of its J0 throughput, with an absolute increase of 38 ms. |
| Warm unchanged zero reparses and accepted rows | **PASS at core** | All warm probes kept the row count and recorded zero parsed lines and zero archive committed bytes. The native critical-path file-open count remains unmeasured. |
| Bounded queue, integrity and historical silence | **PASS for exercised workloads** | The desktop notification queue has a 128-entry capacity and recovers via scanning. Under the mixed test, no logical records were lost or duplicated, and archived input had zero live admissions. The native process-tree memory delta remains unmeasured. |
| Native first paint, usable launch and responsiveness | **BLOCKED** | J0 and J6 lack native end-to-end results on available hardware. The outstanding runs must verify J0's 2 s first contentful paint, 3 s usable navigation, 100 ms p95 interaction and 2 s clean-close targets. The J6 5 s first-useful and 3 s warm targets also remain open. |

The large single-file corpus makes its only file the active tail. Each bounded current-session slice advances the durable checkpoint, reduces the batch against live state and persists projection changes before the tail can reach its startup cut. This repeatedly revisits a growing projection and indexes. The matched probe accounts for all 98,304 lines and records the resulting cost. J5's single-file archive measurement adds a separate current journal, so its tail was small. The release issue is first-run catch-up of a large active journal. A repair needs to retain restart checkpoints, canonical current-session state and the live admission cutoff while reducing repeated projection work. [Current-session read path](../../src-tauri/src/journal.rs) · [Projection transaction](../../src-tauri/src/db/journal_write.rs) · [J5 workload](J5-database-optimization.md)

## Migration and rollback

The Rust suite covers representative schema-6, -7, and -8 fixtures and a newer-schema refusal. It verifies database settings, saved data, raw records and retained checkpoints across migrations. The J6 failure fixture injects an index-name conflict into schema 8. Migration 009 rolls back, the previous indexes and version marker survive, and a copy of the pre-migration backup can be restored and migrated. A disposable malformed header is rejected with its original bytes intact. An existing newer-schema database is refused with its version and data preserved. [Migration regressions](../../src-tauri/src/db/journal_write.rs) · [Schema 009](../../src-tauri/migrations/009_explorer_history_order.sql)

On upgrade, keep the old SQLite file and its sidecars together until the current version opens successfully. The application creates and verifies the compatible pre-J2, pre-J3 and pre-J5 backups at the applicable transitions. For rollback from J6, close Preview and preserve the version-9 database and sidecars. Restore a copy of the verified version-8 `.pre-j5.sqlite3` into an empty Preview data directory and use the matching older build. Any preferences, builds or workspace changes made after that backup remain in the preserved newer database. The journals can supply missed events on the older build. [J5 migration details](J5-database-optimization.md#migration-and-rollback)

## Targeted fixes

- Restored the localized Browser Preview label in the shell after the full localization suite found it replaced by Live unavailable.
- Preserved the compact layout of the closed sync disclosure so the existing larger-text Explorer view retains its vertical space.
- Updated the build and voice integration checks to identify their own status messages after the added journal announcement created a second status region.
- Added release fixtures and reproducible Windows package, restart and matched-corpus checks.

## Verification commands and results

Commands ran from the repository root. Rust used release MSVC 1.90.0 with Visual C++ 14.44, SDK 10.0.26100.0, a temporary `CARGO_TARGET_DIR`, Preview `TAURI_CONFIG` and scratch `TS_RS_EXPORT_DIR`. The Windows build used the cached Ninja configuration and the locally installed CMake and Ninja. Browser tests used local Edge 158.0.4370.61.

| Command | Observed result |
| --- | --- |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib -j 2` | 491 passed, 17 ignored. The mixed stress and timing probes below are separate opt-in runs. |
| `cargo clippy --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --bin frameshift-command -- -D warnings -A clippy::nonminimal_bool` | Passed with the prior-phase lint allowance. |
| `rustfmt --edition 2021 --check --config skip_children=true src-tauri/src/journal_scheduler/tests.rs src-tauri/src/journal_scheduler/release_tests.rs src-tauri/src/db/journal_write.rs` | Passed. |
| `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run i18n:validate` | Passed. |
| `npm.cmd test -- --maxWorkers=4` | 4,521 passed across 123 files. The default worker run had three test timeouts during concurrent work. The controlled rerun used the existing test deadlines. |
| `npm.cmd run test:ui -- --workers=4` | 283 passed after the localized Preview label, compact sync disclosure and status-selector fixes. The Explorer sizing case also passed in a clean baseline checkout. |
| `npm.cmd run format:check` | Failed with 401 flagged files in the working tree. A clean checkout also failed. The scoped check passed for the sync component, sync CSS and voice test. Navigation and Ships Studio test files already failed on the clean checkout. |
| `git diff --check` and `node --check docs/journal-engine/measure-j6-j0-corpora.mjs` | Passed. |
| `node docs/journal-engine/check-j5-crash.mjs $test` | Passed on Windows with a forced exit, SQLite quick check and checkpoint comparison. |
| `ctest --test-dir .tools/tactical-hud/win32-x64 --output-on-failure` and `node scripts/test-tactical-hud-native.mjs` | Two C++ tests passed. A native D3D11/DirectComposition helper run passed protocol acknowledgement, hide, emergency handling and heartbeat exit. |
| `npm.cmd exec --offline tauri -- build --features preview --config src-tauri/tauri.preview.conf.json --bundles nsis --ci --no-sign` | Built the local x64 installer. The initial CMake job selected NMake against an existing Ninja cache. Retrying with Ninja succeeded. Vite emitted its config-loader and bundle-size warnings. |
| `& $smoke $installer -DisposableAccount` | Installed and removed app files. The HUD helper was present and all four bundled notices verified. Supertonic models provision separately. Registration was missing in the disposable account. A read-only diagnostic attempt to open `HKCU\Software` with write access returned `Requested registry access is not allowed`. The 69,768,438-byte package returned Authenticode status `NotSigned`. [Package receipt](J6-windows-package.json) |
| `node docs/journal-engine/measure-windows-desktop.mjs $generator $app small --disposable-account` | Process started. The debugger was unavailable after 120 seconds. Installed WebView2 was 158.0.4370.61. The available EdgeDriver was from major version 154. |
| `node docs/journal-engine/measure-windows-desktop.mjs $generator $app during --disposable-account --sqlite-only` | Process started. No first archive batch was observed within 120 seconds. |
| `wsl.exe --list --quiet` | WSL unavailable. Docker and Podman were also unavailable. |

Use the prepared Preview toolchain to reproduce the core cases. Set `$test` to the `frameshift_command_core` executable printed by Cargo and `$installer` to the resulting NSIS setup executable. The example's `native-*` scenarios generate the J0 journals and disposable app data. The measured runs used the MSVC J0 generator saved during the baseline. The driver validates scenario counts, seed, bytes and unchanged reparse counters in each run and removes each owned fixture directory.

```powershell
npm.cmd run build:preview
$env:TAURI_CONFIG = Get-Content -Raw -Encoding UTF8 src-tauri/tauri.preview.conf.json
cargo build --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --example j0_journal_baseline
cargo test --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --no-run
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'src-tauri/target' }
$generator = Join-Path $target 'release/examples/j0_journal_baseline.exe'
& $test --ignored --exact 'journal_scheduler::tests::release_tests::large_mixed_journals_match_clean_import_after_restart' --nocapture
node docs/journal-engine/check-j5-crash.mjs $test
node docs/journal-engine/measure-j6-j0-corpora.mjs $generator $test docs/journal-engine/J6-j0-corpora.json
& $test --ignored --exact 'journal_scheduler::tests::measure_live_commit_latency_during_backfill' --nocapture
$smoke = [scriptblock]::Create([IO.File]::ReadAllText((Resolve-Path docs/journal-engine/smoke-j6-windows-package.ps1).Path))
& $smoke $installer -DisposableAccount
```

## Operator notes

- **First run.** Connect the folder under **Settings → Journal Connection**. Live readiness and the archive phase appear separately. The current view can be usable while older records are still being checked. **Sync details** shows the scope, timestamps, files, known coverage and errors. A completed scope covers the observed files in that folder and selection.
- **Control background work.** Open **Journal & Performance** in the same category. Balanced and All available history are the defaults. Pause preserves the archive checkpoint and allows live monitoring. The pause survives restart. Resume continues from committed data. Changing scope keeps history already imported.
- **Recover a failed import.** Confirm the journal path is still available and readable. Free space on the database volume if writes failed. Use **Retry archive errors** after restoring the source. Keep a missing or renamed original journal available if the app asks for identity evidence. Leave the game journals intact.
- **Recover storage.** Close Preview before copying SQLite files. Move an unreadable database and existing sidecars aside together and keep them for recovery. Open a copy of a verified compatible backup in a separate Preview directory. Follow the version-specific rollback procedure above for an older app.

## Outstanding platform acceptance

- **Windows.** Use a fresh interactive Windows account or VM with a compatible WebView2 runtime. Run the package smoke above and verify the per-user Programs entry. Install the combined Preview package and launch against a synthetic folder. Run the J0 native probe for disconnected, empty, small, multi-year, single, warm, appended and during, with five runs per scenario. Measure first paint, a completed Settings navigation action, live readiness, live-to-visible updates during import and a normal close with work pending. Verify per-user upgrade and rollback on a copied database and exercise overlay presentation and local Supertonic output. [Native probe](measure-windows-desktop.mjs)
- **Linux.** Use a supported Linux desktop or VM with the repository's WebKitGTK and X11 or XWayland prerequisites. Run `npm ci`, `npm run desktop:preview:linux` and `cargo test --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib`. Install the resulting package and repeat the Windows startup, migration, live, pause, recovery and shutdown scenarios on WebKitGTK. Verify journal permissions, Proton journal paths, game overlay and local speech output on that desktop. [Linux build workflow](../../.github/workflows/linux-build.yml) · [Linux install notes](../INSTALL-LINUX.md)

## Release checklist

- [x] Verify chronological import parity, restart, source preservation and quiet historical ingestion.
- [x] Rehearse schema migration, version refusal and backup rollback on disposable copies.
- [x] Run integrated core and browser regressions, localization and the Windows native HUD helper.
- [ ] Resolve the large active-file performance miss and repeat the matched core probes.
- [ ] Pass the Windows per-user package lifecycle and interactive desktop acceptance.
- [ ] Build, install and verify the Linux package and native desktop.
- [ ] Confirm native timing and resource targets on both platforms and repeat acceptance on the exact candidate commit.
