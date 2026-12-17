# J2 — Persistent incremental indexing and recovery

## Scope and gate

J2 adds persistent file generations and resumable indexing to the J1 worker on `2.0.0`, based on `908ba7c4fad5790b2399b45605fe918a304d04b3`. J1 passed its Windows startup check. The journal inputs for automated J2 verification are synthetic. Database upgrade, failure and backup tests use disposable copies. [J1 report](J1-nonblocking-startup.md) · [J0 migration policy](J0-audit-and-baseline.md#proposed-contracts)

**PASS — durable resume, idempotency, append-only reads and migration safety.** The unchanged samples parsed zero journal lines. Injected failures preserved the committed history and cursor or resumed the staged checkpoint on restart. The version-6 backup and transactional migration were verified on disposable databases.

## Identity and incremental reads

- The manifest scopes each generation to the canonical journal root. It stores the latest normalized path, stable presentation source, native file ID when available, observed length and modification time, committed byte offset, fingerprint, parser revision, and availability. Commander FID and session-header timestamp are recorded when present. Record identity in SQLite is the generation ID plus the byte position. Position also anchors the existing presentation source IDs. Separate physical files can contain identical records, including independent copies. A folder alias resolving to the same canonical root and a renamed or hard-linked member of that root reuse verified native identity. [Manifest schema](../../src-tauri/migrations/007_journal_manifest.sql) · [Identity and coverage](../../src-tauri/src/journal_index.rs)
- Windows uses the handle's volume serial, file index and creation time. Unix uses device and inode. Without a usable native ID, validation falls back to the scoped path and samples. When an unidentifiable file disappears and an unknown path appears in its scope, the worker defers the unknown path until the original name returns. File lengths below the checkpoint, a changed identity or parser revision, a failed fingerprint, and same-length edits with a changed modification time trigger reconciliation. The portable fingerprint takes up to five 256-byte samples from the committed prefix. A quiet file reads those samples and parses zero event-body bytes. An append starts at the verified checkpoint and is bounded by the size observed at open. Concurrent growth is eligible on the next pass. Very small files may fit within the samples. [Framing and reads](../../src-tauri/src/journal.rs)
- A same-inode edit outside the samples can evade detection when it preserves the modification time or grows the file at the same time. This is a bounded append-oriented check. A revision increase requests targeted reconciliation on discovery for each file on the old parsing contract. A compatible change to presentation or a reducer should use its existing projection repair and leave the parser revision alone.
- Directory changes reset inherited commander context. File identity is resolved within one canonical root. Distinct canonical roots are indexed independently, including when a journal archive is moved between roots. The app retains committed history from other roots and derives a newly imported root's commander from that root's records. An entry that lacks its own commander or continuation context is retained as a raw event. The existing reducer still separates Live and Legacy identities.

## Atomicity and recovery

- Initial imports and appends use one commit contract for the archive worker and watcher. Each transaction writes complete records, bounded diagnostics, affected projections and the corresponding checkpoint. A compare-and-swap on generation, revision and offset rejects stale readers. The persisted writer epoch refreshes the projection before a second connection writes after another writer. The game files are opened read-only. [Commit path](../../src-tauri/src/db/journal_write.rs)
- LF and CRLF records advance past their newline. Complete invalid UTF-8, malformed JSON, missing required fields, and oversized records are quarantined by position. Diagnostics retain up to 1,000 positions per generation. The line reader discards an oversized payload after 8 MiB while finding its newline. Batches yield after reaching one MiB of input or 1,024 rejected lines. Incomplete tails advance neither the checkpoint nor the visible state. Unknown valid event types stay in the canonical event store.
- Replacements and truncations stage complete lines and a provisional checkpoint in the same transaction. The old generation remains visible until the shadow scan reaches the end of its captured file. Promotion archives displaced rows, switches the current generation, and reconciles the projection and Explorer and Powerplay indexes together. The cutover is replayed as history. The HUD can refresh derived facts from that replay, and journal rows introduced by reconciliation carry a historical flag. A missing file keeps its current history and can resume when its identity returns. Displaced rows are retained for recovery and can increase database size.
- The cutover retains manual commander controls and saved routes. A route whose confirmed progress depended on a retired generation pauses at the earliest affected waypoint for review. The watcher revalidates companion-file snapshots against the rebuilt session. Until then, the projection reflects the canonical journal.
- In-place reconciliation can replay retained events under the writer transaction. The J1 shell and the independent SQLite preference reads are available during this work. Journal-dependent commands and other writes may wait. The supervisor receives enumerated-file and byte counters plus active, staged, missing and failed coverage. A failed discovery or read retries with cancellation checks and a 1 to 30 second backoff. Recovery enumerates the scope and validates its fingerprints. Files with valid settled checkpoints skip their body reads. [Supervisor](../../src-tauri/src/desktop.rs)

## Migration and rollback

Migration 007 is additive and transactional. It adds the manifest, shadow and displaced rows, generation references, and a queue of legacy sources. On an existing file-backed database, the startup worker first takes and validates a SQLite backup next to the original database with the suffix `.pre-j2.sqlite3`. It uses a same-volume hard link to publish the backup without overwriting an existing copy. A filesystem that cannot publish the backup leaves migration pending. Bootstrap then loads persisted settings and the previous projection. Migration itself does no journal parsing or projection rebuild. The worker verifies legacy sources in the background. [Migration runner](../../src-tauri/src/db.rs) · [Migration 007](../../src-tauri/migrations/007_journal_manifest.sql)

A legacy offset and short prefix provide incomplete evidence about file generation and event coverage. When the original path is available, the worker stages a one-time read from byte zero. An exact match adopts the generation while keeping the existing events and projection. If coverage differs, promotion preserves displaced provenance and reconciles from the raw records. The old copied-journal replay rule applies only to unadopted rows. Legacy files whose paths cannot be matched keep their history. If the same root also presents an unknown file, the connection surfaces a recovery message and defers that file. Restore the legacy files at their original names to resume. Known paths can still make progress while an ambiguous path is deferred.

On migration failure, keep both SQLite files. Fix the environmental cause or restore the verified pre-J2 backup with the app closed and the original database and any `-wal` and `-shm` sidecars moved aside together. To run J1 again, restore a copy of the pre-J2 backup into J1's data location. Older executables lack 007's generation semantics, so a J2 database requires a J2-compatible build. The J2 opener rejects a newer schema. Rollback restores settings, saved builds and projections as of the backup.

## Verification

The test corpus includes unchanged restarts, append and rotation, hard links and rename, missing and restored files, same-size replacement and interior edits, invalid encoding and partial records, distinct identical payloads, commander and directory isolation, overlapping writers, schema migration with retained settings and saved builds, migration rollback, and interruption before and after commit. The tests compare recovered record counts, offsets and material projections with a clean import and exercise a failed shadow promotion. [Index tests](../../src-tauri/src/journal/index_tests.rs) · [Upgrade and rollback tests](../../src-tauri/src/db/journal_write.rs) · [HUD regressions](../../src-tauri/src/hud_telemetry.rs)

### Warm startup and journal I/O

The MSVC release probe used the J0 synthetic corpus on Windows 11 Pro build 26300, Ryzen 7 7700X, and a fixed NTFS temporary volume. Every case creates a new database, then closes and reopens it before timing the unchanged and appended scans. The OS file cache was uncontrolled. The timings cover the Rust core. The byte counters separate actual journal body reads from fingerprint samples and exclude SQLite I/O. [Raw J2 runs](J2-index-measurements.json) · [J0 baseline](J0-baseline-measurements.json) · [Probe source](../../src-tauri/examples/j0_journal_baseline.rs)

| Corpus | Core warm DB open | Unchanged scan | Enumeration within scan | Warm fingerprint bytes | Warm body bytes / lines parsed | Body bytes / lines after append |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 events, 2 files | 4.51 ms | 0.78 ms | <1 ms | 2,560 | 0 / 0 | 109 / 1 |
| 55,296 events, 144 files | 374.35 ms | 36.70 ms | 4 ms | 184,320 | 0 / 0 | 109 / 1 |
| 98,304 events, 1 file | 683.77 ms | 0.59 ms | <1 ms | 1,280 | 0 / 0 | 109 / 1 |

Warm database open and the unchanged scan took about 411 ms together for the multi-year corpus and 684 ms for the large single file. Fingerprint time is included in the scan along with manifest queries. The appended scan validated the previous anchors and persisted the new checkpoint, with 185,600 sampled bytes for the multi-year corpus and 2,560 for the single file. An early record-count cap pushed fresh single-file import to 36.0 s. Byte-sized batches for valid records and a cached insert statement brought the final J2 run to 17.6 s. The J0 median was 17.2 s.

The installed-shell target of 1–3 seconds remains unverified for J2. The 9 December 2026 warm probe launched the release executable with the disposable multi-year database and timed out after 120 seconds waiting for the WebView2 debugger. The browser startup regressions passed with simulated IPC. [Windows probe](measure-windows-desktop.mjs)

### Commands and results

| Command | Result |
| --- | --- |
| `cargo build --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --bin frameshift-command --example j0_journal_baseline -j 4` | Windows x64 MSVC release build passed. |
| `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib -j 4 --quiet` | 459 passed, 13 existing cases ignored. TypeScript test exports went to a temporary directory. |
| `cargo clippy --offline --locked --manifest-path src-tauri/Cargo.toml --release --features 'preview,tauri/custom-protocol' --lib --bin frameshift-command -- -D warnings -A clippy::nonminimal_bool` | Passed with the known J1 `nonminimal_bool` findings allowed. |
| `j0_journal_baseline.exe j2-small`, `j2-multi-year`, `j2-single` | All three corpus runs passed their import, unchanged and append checks. |
| `npm.cmd run check` | Passed. |
| `node node_modules/@playwright/test/cli.js test tests/ui/nonblocking-startup.spec.ts --workers=1` | Two passed, with the fixture dev server started separately and shut down after the tests. |
| `rustfmt --edition 2021 --check --config skip_children=true` on changed Rust files | Passed. |
| `node docs/journal-engine/measure-windows-desktop.mjs $fixture $app warm --disposable-account` | Windows process launched. WebView2 debugger timed out. |
| `wsl.exe --list --quiet` | WSL unavailable. Native Linux verification remains open. |

## Changed files

- Migration 007, `journal_index.rs`, `journal.rs` and `db/journal_write.rs` implement source identity, framing, checkpoints and promotion. `db.rs` handles migration, backup, scope-aware replay and existing fixture compatibility.
- `desktop.rs` reports counters and retries through the existing worker. `hud_telemetry.rs` carries reconciliation through the existing notification pipeline. `Cargo.toml` enables the Windows file identity API with the existing Windows dependency.
- The Rust tests, benchmark example, raw measurements and architecture guide capture the contract and evidence.

## J3 handoff

Consume the scoped generation and committed-offset contract for the startup cut and live/archive scheduler. Measure cutover latency and validate side-effect isolation across mixed live and historical batches. J2 keeps the J1 worker's existing archive-first startup order.
