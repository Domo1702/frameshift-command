# Flight Recorder, Phase 1

## Using it

In the desktop app, open **Settings → Data & Updates → Database & Diagnostics**.
Flight Recorder starts off. Enable it to record local application and recorder lifecycle events.
It remembers the choice for that channel. Disabling closes the session and keeps existing history.
**Clear recording history** asks for confirmation, stops recording, turns off future recording
and deletes recorder segments. It leaves technical logs, the application database, unrelated files
and game journals alone. The empty directory and writer lock may remain. Deletion is ordinary
filesystem deletion, with no promise of secure erasure from backups or storage media.

The display refreshes while the panel is open. Bytes cover retained segment data, including
the open segment. Drops count rejected submissions in the current recording session.
If storage fails, recording stops. Check the setting after correcting storage access.
A saved opt-in may still be active on the next launch. Only the main desktop window can
request Status, Enable, Disable or Clear. Browser fixtures have no recording controls.

There is no upload, bundle generation or offline session replay in this phase.

## Ownership and privacy

Rust owns the schema, command contract, capture and storage. The existing technical log stays
independent. The only frontend inputs are the four actions in the generated RecorderAction type.
The recorder has no transport, game automation, native helper, provider or journal access.

The desktop startup path resolves its existing channel data root, including its existing test
override. Recorder storage uses `flight-recorder-v1` or `flight-recorder-preview-v1` beneath that
root. Even identical override directories keep recorder settings and data separate. Consent is
the presence of the recorder-owned `enabled` file. No database migration or backfill is required.

Local files are **unencrypted**. On Windows the directory uses a protected inheritable owner
and SYSTEM DACL. On Unix it uses mode 0700 with 0600 files. The worker checks for links and
reparse points and takes an exclusive writer lock. These controls assume a trusted app data
root. They cannot protect against a hostile process running as the same user, privileged
accounts, backups, or every filesystem race. Do not send these files to support.

## Event catalogue and coverage

The v1 event holds a random 128-bit session ID, a writer-assigned session sequence and a
typed observation. Observation time is UTC milliseconds and elapsed microseconds since
recorder initialization. The producer token identifies a submission attempt across threads.
Tokens can be missing or out of numerical order in a file. Only writer sequence describes the
serialized order. Causal references, request IDs, source timestamps, epochs and revisions are
optional numeric fields. This phase leaves unobserved values empty.

| Source | Events |
| --- | --- |
| Application | RuntimeReady when the active recorder observes startup completion |
| Recorder | Started for saved consent, Enabled for a new opt-in, Disabled, Shutdown, Cancelled |
| Health | Gap with the rejected count, Recovered with interrupted and truncated segment counts |
| Checkpoint | Version, RecorderLifecycle coverage, channel, cumulative drops and SHA-256 digest |

Checkpoint input is the fixed-field integer and boolean scope struct serialized as compact JSON
in declaration order. Changing that encoding requires a new checkpoint version. Checkpoints run
at session start and approximately every minute. They provide no gameplay state or replay guarantee.
No raw JSON input, exception strings, usernames, FIDs, paths, voice, chat or snapshots are collected.
Startup completion is best effort. A crash may lose queued observations and unflushed gap counts.
An interrupted file is evidence of an unfinished write session, not a diagnosis of the cause.

## Storage and failure handling

The worker receives fixed-size messages from a bounded 4,096-slot channel. Producers use
nonblocking submission. One atomic counter tracks overflow even when the queue is full.
A generation separates sessions. Status and control replies have a two-second timeout.
The app shares its existing shutdown deadline with the recorder. A worker cannot hold up exit
past that deadline waiting for disk.

Files use 32 hexadecimal digits of session ID followed by 16 hexadecimal digits of first
sequence. The active suffix is `.partial`. Finalization syncs the file and renames it to
`.segment`. Each frame stores a big-endian four-byte length, at most 4,096 bytes of typed
JSON and a 32-byte SHA-256 corruption check. Checksums provide no sender authentication.
Recovery checks the prefix, schema, session and consecutive sequence. For a torn tail it copies
the verified prefix to a private scratch file before replacing the partial. An interrupted repair
can retry from the original. Unknown schemas fail closed. No format upgrade rewrites old data.

Rotation occurs at 4 MiB or about one hour. Maintenance removes the oldest segments to reserve
space within 100 MiB and expires segments aged seven days by file modification time. Expiry is
checked on opening and during periodic maintenance, so files can remain while the app is closed.
No automatic deletion of older format directories is planned.

## Local verification

Run the repository Full verification workflow. The scheduler benchmark requires desktop features.
Use the same toolchain, hardware, feature flags, synthetic inputs and build profile in both runs.

```powershell
cargo test --locked --manifest-path src-tauri/Cargo.toml --all-features --lib flight_recorder
cargo test --locked --manifest-path src-tauri/Cargo.toml --all-features --lib measure_emission -- --ignored --nocapture
cargo test --locked --manifest-path src-tauri/Cargo.toml --all-features --lib measure_scheduler_and_history -- --ignored --nocapture
npm test -- src/components/RecorderSettings.test.tsx
```

The timing probe measures 10,000 disabled and 10,000 enabled submissions in paced batches.
The J5 multi-year probe uses 55,296 synthetic archive records. It measures the scheduler in
isolation and does not start the desktop recorder. Compare repeated runs after warm-up.
Neither probe measures GPU frame time or native overlay latency. Those remain manual gates.

## Phase 1 measurement record

Windows x64, Rust 1.99.0 MSVC, debug test profile, all features. Baseline source was
`57181b3c817066205c1530b38b10f9b092d24d40`. Five alternating J5 runs used its unchanged test
executable and the Phase 1 working-tree executable before the final recovery hardening.
An earlier candidate run under competing Playwright load took 28.04 s and is excluded from
the paired sample. The test binary runs the scheduler without desktop initialization.

| Pair | Baseline import (s) | Candidate import (s) | Disabled p95 (µs) | Enabled p95 (µs) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 14.240 | 14.757 | 0.1 | 0.5 |
| 2 | 14.250 | 15.464 | 0.1 | 0.5 |
| 3 | 14.187 | 13.928 | 0.1 | 0.5 |
| 4 | 14.607 | 15.090 | 0.1 | 0.5 |
| 5 | 15.200 | 14.801 | 0.1 | 0.4 |

Median scheduler import was 14.250 s versus 14.801 s (+3.9%). The scheduler probe does
not isolate recording overhead. Before broadening capture, measure the instrumented path
with recording off and on in the same executable. All five paced emission probes reported
zero drops. A final emission run after recovery changes gave enabled p50 0.3 µs, p95 0.4 µs,
p99 9.1 µs and maximum 55.8 µs with zero drops. The measured interval ends at queue
submission. It excludes persistence and cannot establish a frame-time budget.
