# Flight Recorder

## Using it

In the desktop app, open **Settings → Data & Updates → Support & Diagnostics**.
Flight Recorder starts off. Enable it to record local lifecycle, journal processing, HUD, snapshot and integration diagnostics.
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

Use **Review bundle** to inspect the selected range and missing sources before saving an
encrypted file. A build without a recipient or source revision allows review only.
See [encrypted support bundles](FLIGHT-RECORDER-BUNDLES.md). The desktop has no upload or bundle import. See [offline maintainer replay](FLIGHT-REPLAY.md).

## Ownership and privacy

Rust owns the schema, command contract, capture and storage. The existing technical log stays
independent. Generated RecorderAction controls recording. Generated Boundary accepts only typed observations.
The recorder has no transport, game automation, native helper, provider or journal access.

The desktop startup path resolves its existing channel data root, including its existing test
override. Recorder storage uses `flight-recorder-v1` or `flight-recorder-preview-v1` beneath that
root. Even identical override directories keep recorder settings and data separate. Consent is
the presence of the recorder-owned `enabled-v3` file. No database migration or backfill is required.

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
No raw JSON input, exception strings, usernames, FIDs, paths, voice content, chat or snapshots are collected.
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

## Phase 6 activity coverage

Review the expanded disclosure in Support & Diagnostics and enable recording again.
Earlier consent does not activate this version. Explicit enable, disable or clear retires
the older v2 marker. Retained history still follows the existing quota and expiry policy.
The additional observations can reveal activity, service use and timing. They contain no
route contents, place names, ship or player IDs, provider arguments, results, errors,
speech text, headset poses or audio. A provider observation cannot start a request.

| Boundary | Recorded evidence and limits |
| --- | --- |
| Navigation | Save, track, progress, edit and settings groups. Outcomes cover the command including persistence. A lookup cache hit is distinct from a network result, registry suppression or cancellation. |
| Provider calls | Canonn, route knowledge, EDSM, market attempts and nearby Spansh fetches. Success refers to the fetch, before subsequent cache writes or UI delivery. Cache-only returns do not imply a provider call. |
| HUD projections | Mining, exobiology and combat changes carry presence. Mining and exobiology include the combined notification eligibility flag. Actual notices have separate evidence. Unchanged projections emit nothing. |
| Speech | Voice worker job transitions and test flag. Elite Intel v1 announcements retain separate lifecycle observations. Completion cannot prove audibility. |
| VR | Changes in normalized native status, including tracking, scene, calibration and visibility after emergency suppression. Timing-only changes are ignored. No inferred headset presentation. |
| Recovery | WebView2 renderer exit, automatic reload requested or suppressed, reload call result. Reload success does not prove a fresh frame. Native helper restart remains separate. |

Async spans use the existing bounded queue. Terminal events refer to the accepted start
token and carry monotonic microseconds. A dropped future records Abandoned when possible.
An opt-out or new recording invalidates the old span. Missing starts remain unlinked.
All new event families are timeline-only. A missing row does not establish inactivity.
See [integration limits](ELITE-INTEL.md#local-flight-recorder-observations).

## Phase 2 observations

Capture is still off by default. If you enabled Phase 1, review the new categories in Settings
and opt in again. There is no automatic conversion of consent. The Phase 2 policy used
`enabled-v2`. Phase 6 requires new consent. Old segments expire under the same retention rules and can be cleared.
Local data remains unencrypted. Timing, HUD activity and tool categories can reveal patterns of
play. There are no system names, coordinates, commander identifiers, free text or audio in these
events. No report is sent to Elite Intel, FrameShift maintainers or an online service.

### Reading a trace

The `Trace` payload in the v1 envelope has a closed Rust `Fact` variant, defined in
`src-tauri/src/flight_recorder/wire.rs`. Older lifecycle-only readers cannot interpret this
variant. An old partial file with an unsupported event stops recording instead of guessing
at its contents. Coverage of the checkpoint remains RecorderLifecycle only.

| Boundary | Recorded evidence | Interpretation |
| --- | --- | --- |
| Journal worker | Job, Archive, WatchSample and Scheduler | Worker start, cancellation, retry, archive jobs, publication failure, live readiness, queue overflow and timing. Watcher samples use the existing 30-second metrics interval. |
| Journal reader | Batch, Unchanged, Admission, Rejected, Commit | Byte positions without source paths, parse counts, freshness, history demotion, staged imports, cursor conflicts and commit outcome. No game IDs or line data. |
| State | Applied | A nonhistorical call returned from the existing state reducer. A later transaction failure can still roll it back. Bulk history has summary coverage only. |
| Publication | Snapshot | Stream revision, patch base, fetch requirement and send outcome. The WebView must independently report acceptance. |
| HUD | Ingest, Production, Adaptive and Notice | Ingestion counters, historical flag, Status presence and session freshness, activity/reason codes, notice policy, cooldown, aggregation and capacity. |
| Gate | Gate and Action | Typed visibility policy, session offset clamped to −1001…0 ms, process known flag, normalized context, emergency state, live decision, stale presentation, test mode and final permission for desktop and VR. |
| Helper | Helper, Ack, Status and Performance | Launch epoch, queued command ID and class, readiness, expected/observed ACK, latency, watchdog, disconnect/retry, focus, minimization, reported visibility, frame time, presentation rate and memory. Performance is sampled every five seconds. |
| Snapshot client | Boundary.Snapshot | Listener setup, frame arrival, stale rejection, accepted revision, base mismatch and refresh outcome. |
| Elite Intel | Boundary.Intel and LocalFallback | Local registration, connection epoch, tool category, request reference, duplicate, abort, timeout, late result, speech lifecycle and fallback selection. |
| Loss | Gap and Boundary.Loss | Recorder submission loss and separate WebView queue overflow. An interrupted or unavailable bridge can also lose observations before the loss report reaches Rust. |

A batch is the parent of its admissions and commit outcome. Live state application points
to the admission. The worker links downstream production to the most recent batch result in
the slice where one exists. A native gate references the observed production input. Its queued
command references that gate and an ACK references its pending command. The first event in a
new helper process starts a new epoch even when command IDs restart at one. Use the stream
revision to match a snapshot with WebView observations. Match an Elite Intel operation by
connection epoch and opaque request reference within the same WebView lifetime. Correlation
does not survive a WebView reload or eviction of the bounded reference map.

Use the actual desktop and VR permission bits for the outcome. A live Eligible result can still
be withheld while the presentation is stale. An ACK reports command processing only. A STATUS
message reports helper state and cannot prove that the user saw a frame. Browser observations
are untrusted and cannot enable the recorder, clear the emergency latch or change a decision.
Thread scheduling can put a transport receipt before the sender records its return. Never
infer causation solely from adjacency, or infer missing input from a gap.

### Boundary limits

Only the main window can submit the generated `Boundary` variants. The frontend holds at most
64 waiting observations plus one in flight, with up to 128 volatile request mappings. Unknown
tool names become Unsupported. Raw protocol IDs are used only for in-memory matching.
Rust checks the active consent generation, rejects unsupported fields and limits WebView
admissions to 128 per second. Old callbacks cannot write into another recorder generation.
The initial stream can start before recorder status is known. Such early observations are not
buffered. Command and observation times use the Rust arrival clock. Elite Intel durations use
the client monotonic clock and represent time since the first matching request.

The Rust helper protocol remains v2 and the Elite Intel socket protocol remains v1. The
recorder does not change application state, command ordering or rendering permissions.
No game automation, new network service, encrypted export or deterministic session replay is
part of this phase.

### Regression probes

`journal_to_gate_and_ack_is_linked_and_redacted` uses temporary synthetic input, a memory
database, real Production, the visibility decision, renderer encoder and reply parser with
in-memory channels. It exercises an invalid line, stale Status, repeated hyperspace transitions,
focus loss, minimization, process replacement, stale presentation, emergency hide, wrong ACK,
helper restart and watchdog. It verifies links and searches the persisted events for canaries.

```powershell
cargo test --locked --manifest-path src-tauri/Cargo.toml --all-features --lib measure_recorder_scheduler -- --ignored --nocapture
npm test -- src/lib/flight-recorder.test.ts src/lib/elite-intel.test.ts src/lib/snapshot-stream.test.ts
```

The scheduler comparison executes the same synthetic J5 workload with the recorder disabled
and enabled in one executable. It does not initialize the desktop, UI or renderer.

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

## Phase 2 verification record

### Changed files

Paths below are relative to the indicated directory.

- Root and docs — `ARCHITECTURE.md`, `docs/ELITE-INTEL.md`, `docs/FLIGHT-RECORDER.md`.
- `src-tauri/src` — `db.rs`, `db/journal_write.rs`, `desktop.rs`, `flight_recorder.rs`,
  `flight_recorder/{schema,storage,tests,trace}.rs`, `hud_notifications.rs`, `hud_telemetry.rs`,
  `journal.rs`, `journal_scheduler.rs`, `journal_scheduler/benchmark.rs`, `tactical_hud.rs`,
  `tactical_hud_desktop.rs`, `tactical_hud_desktop/recorder_tests.rs`, `voice.rs`.
- `src/lib` — `bridge.ts`, `database.ts`, `elite-intel.ts`, `elite-intel.test.ts`,
  `flight-recorder.ts`, `flight-recorder.test.ts`, `snapshot-stream.ts`,
  `generated/{Boundary,IntelStage,IntelTool,RecorderStatus,SnapshotStage,commands}.ts`.
- Settings and fixtures — `src/components/RecorderSettings.test.tsx`,
  `src/localization/locales/{de-DE,en-GB,es-ES,fr-FR,pt-BR,ru-RU}/settings.json`,
  `tests/elite-intel-server.mjs`.

### Acceptance checklist

- [x] All-feature Rust suite passed 534 tests with 19 ignored. The stable recorder subset
  passed 18 tests with one ignored. The emission and paired scheduler probes ran separately.
- [x] Frontend tests passed 4,744 cases. Playwright passed 284. Type checking, ESLint,
  localization checks, production web build and all-feature Clippy passed independently.
- [x] Synthetic records cover the journal-to-helper chain, redaction canaries, stale revisions
  and reconnection. A delayed HGE lookup now checks the pending controller before completing
  a request, so it cannot complete a newer request that reused the ID.
- [x] Windows native D3D11/DirectComposition smoke test passed. ACK took 46.31 ms, the hide
  report 123.66 ms and emergency ACK 31.64 ms. The synthetic frame took 5.67 ms and the
  helper used 43 MiB. This separate smoke test does not measure recorder overhead.
- [ ] Full verification stopped at Prettier on 818 files. Checking the tree with
  `--end-of-line auto` passed. The dependency audit still flags Vite (critical,
  GHSA-p4f5-76q4-ffq7) and parse5 (high, GHSA-wp8c-jm64-5g84).
- [ ] The proposed frame-time regression limit of 2% remains unverified. Live game,
  VR, Linux, extended soak and installer checks remain open.

### Paired scheduler measurements

Windows x64, MSVC Rust 1.99.0, debug profile, all features. The paced queue submission
probe measured p95 of 0.1 µs disabled and 0.4 µs enabled, with zero drops. Enabled p99
was 8 µs. This meets the proposed 1 ms p95 target for that probe only.

Each row uses the same J5 workload with recording off first and on second. Times are
milliseconds. Live p95 measures the scheduler after import.

| Pair | Import off | Import on | Live p95 off | Live p95 on |
| --- | ---: | ---: | ---: | ---: |
| 1 | 15311.26 | 14275.67 | 377.32 | 413.35 |
| 2 | 13335.86 | 14511.92 | 347.81 | 364.77 |
| 3 | 14198.82 | 14175.41 | 368.53 | 374.17 |

Median import increased by 0.54%. Median live p95 increased by 1.53%. Live p95 was
higher in all three pairs. No run reported a drop. Enabled runs wrote 280,602 to
281,223 bytes each. Three fixed-order pairs cannot separate recorder cost from cache
effects or normal variation. Repeat with alternating order before drawing conclusions
about live latency.

Phase 3 adds [encrypted support bundles](FLIGHT-RECORDER-BUNDLES.md). The maintainer
retains the private key outside this project.

## Phase 6 activity evidence

### Changed files

- `src-tauri/src/flight_recorder/{wire,trace,schema,storage,tests}.rs`,
  `src-tauri/src/flight_recorder/{bundle/package,bundle/tests,replay,replay/tests}.rs`
  add consent v3, linked async operation spans, optional activity counts and replay rows.
- `src-tauri/src/{desktop,navigation_desktop,hud_telemetry,voice,tactical_hud_desktop,tactical_hud_vr,renderer_recovery}.rs`
  record provider and route outcomes, projection changes, voice jobs, normalized VR
  status changes and renderer recovery.
- `src/lib/{elite-intel,elite-intel.test,flight-recorder.test,generated/BundleSummary,generated/IntelStage}.ts`,
  `src/components/{RecorderSettings,SupportBundle,SupportBundle.test}.tsx` and six locale
  settings catalogues record unmatched speech, skew-resistant timing and the new disclosures.
  `tests/elite-intel-server.mjs` rejects local-recorder metadata if it appears on the v1 socket.
- `ARCHITECTURE.md`, `docs/{ELITE-INTEL,FLIGHT-RECORDER,FLIGHT-RECORDER-BUNDLES,FLIGHT-REPLAY}.md`
  describe added scope and limits.

### Verification

- [x] 545 Rust passed, 19 ignored. Sixteen focused offline tests passed. Offline replay and
  desktop all-target Clippy passed. The full Rust test run includes the desktop feature.
- [x] 4,750 frontend tests, 284 browser cases and four localization script tests passed.
  TypeScript, ESLint, all six localization checks, production web build and changed-file
  Prettier passed. The native D3D11/DirectComposition smoke test passed.
- [x] Emission queue p95 was 0.1 µs disabled and 0.5 µs enabled, with zero drops. This does
  not measure persistence, provider duration or renderer frame time.
- [ ] Full verification stopped at 815 repository-wide formatting findings.
  `prettier --check . --end-of-line auto` passed. Audit still reports critical Vite and
  high parse5. The installed Vite differs from the lockfile.
- [ ] No real provider, Elite Intel server, key, headset, live game, Linux build or shared
  cross-application chronology was tested. Public source and separate private tools have
  independent commit histories.

Phase 7 awaits approval. Proposed scope is a jointly agreed cross-application correlation
design with explicit clock and privacy controls. No correlation field or protocol change
was made in this phase.
