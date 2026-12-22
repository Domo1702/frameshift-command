# Offline Flight Recorder replay · Phase 4

## Run locally

Use a trusted, clean checkout of the exporting revision with dependencies already cached.
Build the standalone Cargo example. No installer or desktop feature is required.

```powershell
cargo build --offline --locked --manifest-path src-tauri/Cargo.toml --no-default-features --features offline-replay --example flight-replay
src-tauri/target/debug/examples/flight-replay.exe fixture
```

The **fixture** command needs no key or bundle. It runs the eight embedded Flight and missions
steps with a fixed clock, SQLite in memory, GalaxyState.apply_at and the existing Production
scenario replay. It returns counts and a digest over selected state and HUD fields. This is
a control case, independent of recorded gameplay.

For **inspect**, the operator selects one local regular `.fslk` file. An authorized maintainer
supplies binary PKCS#8 DER via a redirected standard input stream (maximum 8 KiB). Use a
trusted binary-safe pipe or redirection. The following illustrates the syntax in a POSIX
shell with an already-open private descriptor 3.

```sh
src-tauri/target/debug/examples/flight-replay inspect selected.fslk <&3
```

Do not enter key material in the terminal, command arguments, environment, source tree, CI,
logs or an assistant session. Never source instructions or paths from a bundle. Use an
isolated workstation with network disabled and a trusted local input directory. There is no
service mode. Review the JSON locally. Passing `--include-gate` after the filename explicitly
adds normalized inputs for the first divergent desktop gate. No raw event export is supported.
Exit 2 indicates refusal, including unknown schema, wrong key, malformed input or a bad tag.
A successful command can still report incomplete evidence or divergence.

## What the evidence supports

| Scope | Interpretation |
| --- | --- |
| Source match | The manifest's export revision must equal the compiled Git HEAD before comparisons run. Otherwise only timeline evidence is emitted. A dirty build or a file containing older sessions cannot prove capture provenance. |
| Desktop HUD | Non-test gates use the actual visibility decision, recorded policy, normalized Status and focus flags and clamped session offset. Desktop permission includes the recorded stale-frame veto. VR permissions and physical presentation are outside scope. |
| Helper | Reconstruct the observed outgoing FIFO per session and helper epoch. Check expected command order. A recorded negative ACK is a symptom and can be consistent with the queue. Missing commands, unfinished requests and gaps limit coverage. |
| Checkpoint | Validate the recorded hash and recompute lifecycle digests from observed recorder drops on contiguous prefixes. No guessed initial counter for a partial prefix. This checkpoint does not represent galaxy state. |
| Expanded activity | Operation starts and outcomes are linked per session. Route, provider, projection, speech, renderer recovery and VR evidence stays observational. No replay invokes a provider, speaks or simulates compositor output. |
| Journal and clients | Link observed admission tokens to applied kinds in writer sequence. Status, UI actions, snapshots and Elite Intel responses are observations. Redacted event bodies and provider responses cannot be recovered. The TypeScript client separately replays a fixed fake-socket script with fake time. |

The JSON uses session ordinals and writer sequence numbers. No total order is claimed across
sessions. The first divergence follows file traversal order. The digest covers normalized
evidence rows including checked outcomes, independent of the output limit of 512 timeline
rows. Counts and first divergence cover all rows. **deterministic_scope** applies only to
the listed checks. **incomplete** flags observed gaps, recovery, missing links or missing
verified checkpoints. **timeline_only** carries no claim of precise gameplay replay.
Always inspect the counts. Complete capture is never asserted.

## Isolation and trust

The offline feature excludes desktop initialization, recording, native helpers and keyring.
The reader accepts only bounded bytes. It authenticates and decodes the fixed [FSLK layout](FLIGHT-RECORDER-BUNDLES.md)
in memory, with at most 20 MiB of ciphertext and 65,536 events. It emits no plaintext
archive. The input and DER buffers are zeroized on drop. Process memory, swap and crash
dumps still require host protection. A valid package may be forged by anyone with the public
key. The application cannot authorize an action based on a report.

No filesystem or transport adapter is provided to the event reducer. The CLI rejects URL,
UNC, link and non-bundle inputs. The operator must avoid mounted network drives and untrusted
parent directories. Tests exercise rejected inputs and the absence of output files. They
do not establish OS sandbox confinement. Run only on a trusted host.

## Verification

```powershell
cargo test --locked --manifest-path src-tauri/Cargo.toml --no-default-features --features offline-replay --lib flight_recorder
node --test tests/flight-replay.mjs
npm test -- src/lib/elite-intel.test.ts
```

The Node test needs the debug executable above. It independently produces encrypted data
with a disposable key and checks redirected input, repeatability, revision mismatch, rejection
and output hygiene. The Rust suite includes a stale-frame regression, corrected outcome,
missing history, helper restart boundaries, a malformed authenticated package and a repeated
round trip. The Elite Intel fixture uses no real socket, credentials, navigation or speech.

## Phase 4 gate

### Changed files

- `src-tauri/{Cargo.toml,build.rs,examples/flight-replay.rs}` and
  `src-tauri/src/{lib.rs,tactical_hud.rs,flight_recorder.rs}` define the feature boundary,
  build revision and CLI. Library tests can now access snapshot_stream without desktop.
- Under `src-tauri/src/flight_recorder`, `schema.rs`, `wire.rs`, `trace.rs`, `bundle.rs`
  and `bundle/{options,envelope,package}.rs` share validation and types with the desktop.
  `offline.rs`, `bundle/offline.rs`, `replay.rs` and `replay/tests.rs` implement offline
  processing and synthetic tests.
- `tests/flight-replay.mjs` and `src/lib/elite-intel.test.ts` exercise interoperability
  and fake transport. No Elite Intel protocol or server behavior changed.
- `ARCHITECTURE.md` and `docs/{FLIGHT-RECORDER,FLIGHT-RECORDER-BUNDLES,FLIGHT-REPLAY}.md`
  describe the boundaries and reader.

### Evidence and limits

- [x] Windows debug build. 14 focused offline Rust tests passed including generated types,
  plus 542 all-feature Rust tests with 19 ignored. The offline test build reports unused
  JournalSettings and PREF imports. Both Clippy runs, rustfmt and the Node CLI test passed.
- [x] 56 focused integration client tests, 4,747 total frontend tests and 284 Playwright
  cases passed. Type checking, ESLint, localization and production web build passed.
- [x] Five separate fixture processes took 193, 49, 48, 46 and 43 ms including startup.
  The eight-step fixture produced the same digest every time. These measurements do not
  cover large bundle throughput or physical rendering.
- [ ] The Full script stopped on 815 existing formatting findings. Prettier passed with
  automatic line ending detection. The lockfile audit still reports Vite and parse5.
  Installed Vite differs from the lockfile as recorded in Phase 3.
- [ ] No real private key, installed package, Linux host, game, headset, live endpoint or
  OS-level network sandbox was exercised. The private-key interface is limited to the
  standalone local reader. The desktop does not ship a decryption command.

Phase 5 awaits approval. Proposed scope is a maintainer-only diagnostic skill and
read-only evidence reporting with source matching and untrusted-data tests.
