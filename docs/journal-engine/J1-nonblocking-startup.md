# J1 — Non-blocking startup and background workers

## Scope and gate

J1 builds on the J0 audit at `908ba7c4fad5790b2399b45605fe918a304d04b3` on `2.0.0`. The implementation separates shell mount, preference and locale readiness, projection loading, journal discovery, and historical catch-up. The J0 reports and probes were retained. Automated probes and regression tests used synthetic or disposable journal and database inputs. [J0 audit](J0-audit-and-baseline.md)

**PASS — non-blocking startup.** The installed Windows Preview opened in about half a second on launch and restart according to the user, who used it while import ran in the background. The matched browser benchmark demonstrated usable navigation during deliberately stalled IPC. The regression suites passed, including journal append and recovery, worker replacement and shutdown, and restart without duplicate records. The native timing is a manual estimate. Instrumented native first paint, live delivery latency, memory and shutdown timing remain open. [Interactive Windows check](#native-windows-validation)

## Startup and lifecycle

| State or milestone | Owner | User-visible contract |
| --- | --- | --- |
| Opening storage | Desktop startup worker | The main React entry renders using bundled translations. Navigation is usable and workspace data is pending. The startup worker performs SQLite health checks and migrations. |
| Loading cache | Desktop startup worker and preference command lane | SQLite preferences and the configured locale are available. The UI restores saved settings without writing defaults over them. Settings can be opened while the projection and related modules load. |
| Local runtime ready | Desktop startup worker | The snapshot and feature commands are available. The journal operation runs independently. A missing or unreadable configured directory surfaces an error and the Journal Connection settings remain usable. |
| Importing | Journal worker | Directory validation and watcher registration run off the main thread. The UI identifies archive catch-up and may retain the last committed projection. Pages awaiting their first commander show the import status. The watcher queues filesystem notifications while the initial historical pass completes. |
| Watching | Journal worker | The initial archive pass and companion reconciliation have completed. Existing change notifications, tail checks, live projections, and historical alert and speech suppression remain in effect. |
| Startup error | Desktop startup and React shell | A localized recovery message points to the data folder or backup workflow. Shell navigation remains available. A database validation failure preserves the original file. |

The named journal worker owns one replacement slot and one active request. A newer connection or a disconnect cancels the superseded request. The worker registers the existing bounded 128-notification channel and keeps the existing overflow recovery and platform-specific polling. It no longer holds the database mutex while reading or parsing the entire directory. Cursor reads and atomic batch commits acquire the lock independently. Transactions roll back accepted rows, projections and checkpoint changes together if cancellation interrupts a batch. History still runs in the existing order before the watcher drains its initial backlog. [Supervisor](../../src-tauri/src/journal_worker.rs) · [Watcher and startup](../../src-tauri/src/desktop.rs) · [Batch reader](../../src-tauri/src/journal.rs) · [Transactions](../../src-tauri/src/db.rs)

Startup, synchronous feature commands, and preferences have owned blocking workers. The two command lanes accept up to 64 and 32 pending calls respectively and return a typed busy result on saturation. The preference connection can read committed WAL data during an import transaction. Writes use SQLite's normal writer lock and a two-second busy timeout. They may wait for a batch or return a storage error. Desktop shutdown signals cancellation and joins the workers against one two-second deadline. Blocking filesystem calls and individual SQLite calls can outlive that deadline. The process owns the final termination boundary. [Storage and command workers](../../src-tauri/src/desktop_startup.rs)

Watcher publications occur on connection changes and on catch-up completion, with existing coalescing for live watcher events. The main snapshot API uses 64 KiB of UTF-8 data per chunk and sends a revision instead of oversized event frames. Encoded IPC responses include JSON escaping and envelope overhead. The bridge coalesces recovery reads through the existing receiver and reassembles the full snapshot. Other existing endpoints and full legacy snapshot callers retain their contract. [Publication](../../src-tauri/src/desktop.rs) · [Bridge](../../src/lib/bridge.ts) · [Revision recovery](../../src/lib/snapshot-stream.ts)

## Evidence

### Matched browser benchmark

The probe served compiled J0 and J1 Preview renderer bundles locally on Windows 11 Pro build 26300, Ryzen 7 7700X, 16 logical processors and about 31.2 GiB RAM. It used headless Edge `158.0.4370.61`, a 1440 × 960 viewport, a new context per run, and the same synthetic snapshot. It held `get_preference` for 6,000 ms on both bundles and performed a real click on Settings. One warm-up per bundle preceded three alternating measured runs. Timing starts at navigation time origin. [Probe](measure-browser-startup.mjs) · [Raw browser runs](J1-browser-measurements.json)

| Browser milestone | J0 median (range) | J1 median (range) |
| --- | ---: | ---: |
| First paint | 40 ms (36–40) | 40 ms (40–40) |
| First contentful paint | 6,116 ms (6,104–6,172) | **284 ms** (276–296) |
| Settings navigation committed | 6,180 ms (6,167–6,201) | **312 ms** (300–313) |

The browser can initially paint a background while the application awaits IPC. Contentful paint and the navigation check measure when the shell appears and responds. J1 met the five-second target in this controlled browser fixture while preference IPC was still pending. The interactive Windows check below provides a separate observation of responsiveness during actual import. J0’s measured core median wait of 27.35 s established the backend contention mechanism that J1’s independent preference connection and inter-batch releases address. [J0 lock evidence](J0-audit-and-baseline.md#baseline-and-reproduction)

To reproduce, build the J0 source at `908ba7c4fad5790b2399b45605fe918a304d04b3` in a scratch checkout and build the J1 tree using the same installed npm dependencies. Run `npm run build:preview` in each tree and serve each output on loopback. For example, run `npx vite preview --outDir dist-preview --host 127.0.0.1 --port 1421 --strictPort` from the J0 directory and the same command with `--port 1422` from J1. From J1 run `node docs/journal-engine/measure-browser-startup.mjs http://127.0.0.1:1421/ http://127.0.0.1:1422/`.

### Native Windows validation

**Interactive check, 8 December 2026.** The user installed the Windows x64 J1 Preview `2.0.0-rc.1` and reported that it opened within about half a second on launch and again after restart. They used the app while the journal import continued in the background. This is a manual timing estimate. The journal fixture and import size were unspecified. The installer archive passed integrity checks and its executable and Tactical HUD payload were matched to the J1 build. The installer SHA-256 is `1620c71510cfe66a72a8082248b8d672208bb47e9b0ee974b0a82042c5abfe2c`.

Two isolated MSVC Preview launches used the J0 synthetic fixture generator and Windows probe. Both processes started. The debugger attempt timed out after 120 seconds on the empty configured directory. The separate SQLite-only attempt timed out after 120 seconds awaiting the first committed batch of the 55,296-event corpus. These results match the measurement blockers observed at J0. Instrumented native first paint, live event delivery latency, installed-app memory and GUI shutdown timing remain open. `wsl.exe --list --quiet` reported that WSL is unavailable, so no native Linux cases ran. [Windows probe](measure-windows-desktop.mjs)

**Isolated native retry, 8 December 2026.** The same release binary opened a responsive native window with a disposable WebView profile and the 256-event synthetic corpus. A dynamically assigned debugger port responded to target enumeration. Default rendering and a separate `--disable-gpu` launch both recorded repeated WebView2 GPU process exits with `0xC0000022` (`STATUS_ACCESS_DENIED`). The application target never became usable through Playwright, and the synthetic database stayed at zero committed journal rows. Both probe processes were terminated after observation and their disposable profiles were removed. [WebView2 debugger configuration](https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/debug-visual-studio-code)

The backend tests exercise a blocked worker followed by request replacement, a large journal with a pause between committed batches, preference access during a held SQLite write transaction, a missing and empty directory, many files, cancellation with an idempotent restart, and a disposable invalid database. Existing journal, projection, companion, replay, voice, localization and snapshot regressions run in the same suite. Browser tests blocking storage and the initial snapshot show navigation before the IPC returns. The test persists a text-size change while the cache is still loading and navigates while the archive snapshot is held. A separate failure case exercises recovery copy and navigation. [Rust journal tests](../../src-tauri/src/journal.rs) · [Startup tests](../../src-tauri/src/desktop_startup.rs) · [Browser tests](../../tests/ui/nonblocking-startup.spec.ts)

### Verification commands

| Command | Observed result |
| --- | --- |
| `cargo build --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --bin frameshift-command` | Windows x64 MSVC release build passed. It uses the Preview Tauri configuration and the independently built Preview renderer. |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib -j 2 --quiet` | 446 passed, 13 existing manual/profile-dependent tests ignored. The Windows acceptance rerun returned the same counts with `TS_RS_EXPORT_DIR` pointing to a temporary directory. The working-tree binding changes cover the startup phase and command list. |
| `npm.cmd test` | 4,521 passed in 123 test files. The first run exposed a missing `desktop` export in a navigation test mock. The mock now models the browser environment and the complete rerun passed. |
| `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run build:preview`, `npm.cmd run i18n:validate` | Passed. The six locale catalogues validate with zero issues. Vite reported its existing chunk-size and config-loader warnings. |
| `cargo clippy --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --bin frameshift-command -- -D warnings` | Six pre-existing `nonminimal_bool` findings in database repair, markets and mining code. The same check with `-A clippy::nonminimal_bool` passed. Rust formatting checks passed for the changed modules. |
| `node node_modules/@playwright/test/cli.js test tests/ui/nonblocking-startup.spec.ts tests/ui/snapshot-stream.spec.ts tests/ui/localization.spec.ts tests/ui/navigation.spec.ts tests/ui/voice-settings.spec.ts tests/ui/notification-history.spec.ts --workers=1` | 26 browser cases passed. The Linux voice-settings case uses the synthetic browser backend. |
| `node docs/journal-engine/measure-windows-desktop.mjs $example $app empty --disposable-account` | Timed out waiting for the WebView2 debugger in the isolated account. |
| `node docs/journal-engine/measure-windows-desktop.mjs $example $app during --disposable-account --sqlite-only` | Timed out waiting for the first native committed archive batch. |

### Changed files

- `desktop.rs`, `desktop_startup.rs` and `journal_worker.rs` own startup, command dispatch, publication and journal lifecycle. `db.rs` and `journal.rs` separate minimal storage from hydration and scope import locks to batches. The localization, Tactical HUD and voice adapters apply observations or shut down across the new boundaries. The Powerplay test uses the same runtime constructor.
- `main.tsx`, `App.tsx`, `startup.ts`, `bridge.ts`, `settings-storage.ts`, `journal-connection.ts` and the localization session implement shell-first startup, settings hydration, readiness and bounded snapshot transfer. The six navigation catalogues add the recovery message. Rust generated `StartupPhase.ts` and the updated command list.
- Existing and new Rust, Vitest and Playwright coverage exercises the concurrency and startup changes. `ARCHITECTURE.md` records worker ownership. This report, the browser probe and its timing receipt are under `docs/journal-engine/`.

## Compatibility, rollback, and J2 handoff

- J1 uses the existing SQLite schema, event identity, cursor format and transaction rules. The production database schema and dependency manifests have no J1 changes. The extra connection uses the existing tables. Rollback uses the previous build with the same database. Existing backup and corruption guidance continues to apply.
- Initial preferences can wait for SQLite health checks or migrations. The shell can already navigate. A cached application language is applied as soon as the minimal storage phase exposes it. There may be a short interval of bundled English while storage opens.
- Buffered line parsing and pending queues are bounded. Committed projections, the sorted file list, and a snapshot assembled for transport can grow with the dataset. Large projection comparisons and individual calls inside a transaction can still hold the writer beyond the usual batch budget. Warm-start native memory, physical disk I/O, and GUI shutdown timing require an interactive OS run.
- Windows and Linux share the same supervisor and batch logic. The notification and path handling continue to use their existing platform paths. Native Linux, OS permission denial, and a stuck network filesystem require dedicated platform tests. A user can correct the folder and reconnect after discovery fails.
- J2 can build on the owned worker and archive boundaries. Establish a startup cut, independently drain the live tail where ordering is safe, and test that historical processing never creates fresh HUD, notification or Supertonic side effects. Durable file generations, stronger cursors and writer prioritization remain with the later journal phases.
