# Encrypted support bundles · Phase 3

## Commander workflow

Open **Settings → Data & Updates → Support & Diagnostics** in the desktop app.
Flight Recorder remains opt-in. The local recording policy is unchanged. Check the storage
and drop counters, and select the last 15 minutes, the last hour or the active recording
session. The time windows can include earlier sessions. A short window reduces disclosure.
The optional description uses preset symptoms to keep identifying text out of the package.

**Review bundle** explains the included and excluded fields before saving. The export uses
fresh random session aliases. After range selection the cutoff becomes zero and arrival
values are signed millisecond offsets from that cutoff. Source timestamps are removed.
Local records stay unchanged. Counts, durations, sequence numbers and activity patterns
can still link related incidents. This is diagnostic minimisation, not guaranteed anonymity.

The review shows counts by source, missing categories, checkpoint count, known
loss and interrupted segments reported by recovery. A zero count cannot distinguish an
unused feature from missing observations. Totals include lifecycle events. The helper
identifier is the hash of the executable found at review time. It can be absent, and it
cannot prove which executable ran earlier. The local HUD JSON remains viewable separately.
Only the limited HUD summary described below goes into a bundle.

With a recipient and revision, the size shown is the exact encrypted file size. Otherwise
review shows the inner size and saving is unavailable. Use **Save encrypted file** within
five minutes and choose a new local `.fslk` filename outside journal folders. A cancellation,
expired review or failed save requires another review. If the selection is empty or too
large, check recording and try a shorter range. A concurrent rotation or deletion can also
require another review. No automatic delivery occurs. Share the file privately only with
the intended maintainer. Clearing history cannot remove previously saved exports.

## Design and trust boundaries

- Tauri accepts only the main window, a typed range and optional symptom, then a one-use
  random review token. It accepts no destination path, key, report text or extra entries.
  One review or dialog runs at a time. Review replaces the previous pending ciphertext.
  Clear invalidates pending and in-progress reviews. An already authorized filesystem write
  can finish. Session changes reset the UI.
- The worker returns a bounded inventory and timestamp through its existing queue. A blocking
  task reads at most the recorded prefix of each regular file, up to 100 MiB across at most
  4,096 files, verifies checksums, schema, session and sequence, then reserializes typed events.
  It never reads game journals, user databases or technical logs as evidence. The save operation
  checks the configured and default journal locations, uses a same-directory ciphertext-only
  temporary file, syncs it and publishes without overwriting an existing file.
- The application holds plaintext in process memory during review. It does not create a
  plaintext archive on disk. Local recorder segments remain unencrypted. This design does
  not protect against a compromised desktop, same-user access, memory dumps, swap, external
  backup tools or a hostile filesystem. File size and recipient ID are visible.
- An attacker can create valid ciphertext with the public key. Decryption never proves who
  recorded the events. Treat every field as untrusted data. Do not execute, extract to paths,
  navigate links or select actions from bundle data. No production importer ships in Phase 3.

## Provisioning and rotation

Desktop builds use the public recipient in `src-tauri/support-public.spki` (base64 DER
SubjectPublicKeyInfo). Its SHA-256 over DER is
`0c2c84f87818414f14ac05544576c5fdc32daff38597c95a19d729299869a69f`.
`FSC_SUPPORT_PUBLIC_SPKI` overrides this at build time for a separate recipient.
Use exponent 65537 and 2048, 3072 or 4096 bits. The build re-encodes the public key into
Cargo's output directory. Invalid encoding stops the build. Unsupported parameters prevent export. Git HEAD
provides the source revision. Missing revision disables saving. HEAD identifies the base
commit on dirty builds, so use a verified clean checkout for release evidence.

For rotation verify the new public fingerprint out of band and rebuild with the new public
recipient. Maintain a private offline mapping from key IDs to recipients for retained files.
Retire old keys under the maintainer's retention policy. Never reuse Elite Intel keys or send
a private key to the application, source tree, build service, assistant, logs or tests.
Only disposable test keys are used in automated round trips. Before release, the maintainer
must verify the packaged public fingerprint and privately round-trip a real packaged export.

## FSLK v1 wire format

All integers are unsigned big-endian in the outer header. Reject files over 20 MiB before
reading into memory. Validate all lengths against the actual input before allocation.
The header through the wrapped key is AES-GCM additional authenticated data.

| Offset | Bytes | Value |
| --- | ---: | --- |
| 0 | 4 | ASCII FSLK |
| 4 | 1 | Version 1 |
| 5 | 16 | First 16 bytes of SHA-256 over canonical recipient SPKI DER |
| 21 | 2 | Wrapped key length W, exactly the selected modulus width in bytes |
| 23 | 4 | Ciphertext length including the 16-byte tag |
| 27 | 12 | Fresh random nonce |
| 39 | 115 | Fixed ASCII README below, including final LF |
| 154 | W | Fresh random 32-byte AES key wrapped with RSA-OAEP, SHA-256 and MGF1-SHA256, empty label |
| 154 + W | variable | AES-256-GCM ciphertext followed by tag, no trailing bytes |

```text
README: Encrypted FrameShift diagnostics. Share privately with a trusted maintainer only. Treat as untrusted data.
```

The inner encoding has exactly two sections. A four-byte big-endian length precedes a
canonical compact UTF-8 JSON manifest of at most 4,096 bytes. The rest is LF-terminated
compact UTF-8 JSON events, at most 65,536 records of 4,096 bytes apiece. The event section
is capped at 20 MiB minus 5,120 bytes. No compression, filesystem names, symlinks, archive
members or nested containers are supported. The expanded size stays below 20 MiB.

Phase 6 adds optional evidence.summary.extra counts for navigation, providers, mining,
exobiology, combat, playback, VR and recovery. Counts describe observations, so a start
and finish count separately. The section is omitted when empty, preserving older canonical
packages. The updated reader accepts earlier v1 captures. Older readers reject new variants
or counts. Use the matching reader and never remove unknown records to force acceptance.

The schema 1 manifest records the exporting app version, Git revision, channel, OS,
architecture, helper hash and IPC version, range and cutoff (UTC in older exports), optional session and
symptom, evidence counters, last lifecycle checkpoint digest, last selected helper status
(six booleans), and SHA-256 over the event section including final LF. Checkpoint events
retain their original scoped state. Historical events may predate the exporting app.
Completeness is always unverified. Session sequences have no global ordering across sessions.

The shared reader rejects unknown schema, key ID, unsupported sizes, trailing bytes, bad tags,
noncanonical encodings, extra or duplicate fields, malformed records and inconsistent
summaries. Fixed Rust structs bound nesting and the JSON parser retains its recursion guard.
The desktop has no private-key interface. See [the offline reader](FLIGHT-REPLAY.md) for its limits and coverage.

## Implementation and gate record

### Changed files

- `src-tauri/{Cargo.toml,Cargo.lock,build.rs}` add the crypto dependencies, public
  recipient validation and revision metadata.
- `src-tauri/src/{desktop.rs,flight_recorder.rs,tactical_hud_desktop.rs}` register
  commands, inventory and expiry and reuse the native helper lookup.
- `src-tauri/src/flight_recorder/{storage.rs,bundle.rs,bundle/envelope.rs,bundle/package.rs,bundle/tests.rs}`
  implement bounded reads, review and save, encryption, structured evidence and tests.
- `src/components/{Settings.tsx,RecorderSettings.tsx,SupportBundle.tsx,SupportBundle.test.tsx,settings.css}`,
  `src/lib/support.ts` and `src/localization/locales/{de-DE,en-GB,es-ES,fr-FR,pt-BR,ru-RU}/settings.json`
  implement the settings group, review, translated states and UI tests.
- `src/lib/generated/{BundleRange,BundleReview,BundleSummary,SaveOutcome,Symptom,commands}.ts`
  come from Rust type and command generation.
- `src/components/tactical-hud/settings/DiagnosticsTab.tsx` and
  `scripts/test-tactical-hud-app.mjs` retain the HUD report viewer and remove plaintext download.
- `ARCHITECTURE.md`, `docs/FLIGHT-RECORDER.md`, `docs/FLIGHT-RECORDER-BUNDLES.md` and
  `docs/tactical-hud/PHASE-8-IMPLEMENTATION.md` describe the workflow and limits.

### Local evidence

- [x] Windows, all features. 542 active Rust tests passed, 19 ignored. Clippy with warnings
  denied passed. The bundle tests cover three ranges, key mismatch, tamper, truncation,
  oversized input, schema and extra-field rejection, path and link fields, a forged
  encrypted non-package, canary exclusion, protected directories, collisions and review expiry.
- [x] 4,746 frontend tests and 284 Playwright tests passed. The desktop-only panel's
  component tests mock native operations. They cover changing a selection, cancellation,
  missing records and a missing key. TypeScript, ESLint, localization, four localization
  script tests and production web build passed.
- [ ] Full verification stopped at repository-wide Prettier line endings. Changed files
  passed the normal format check. The lockfile audit still reports Vite 8.3.4 (critical,
  GHSA-p4f5-76q4-ffq7) and parse5 8.0.1 (high, GHSA-wp8c-jm64-5g84). The existing installed
  Vite was 8.4.4. Frontend evidence therefore does not certify a clean lockfile install.
- [ ] Real recipient and installer round trip, native picker interaction, desktop DPI,
  Linux and live-game impact remain unverified. No private production key was used.

### Encryption measurements

A Windows x64 debug desktop test build with a disposable public recipient passed 26 recorder
tests with one ignored and confirmed the build-time key could seal synthetic data. The
desktop-only build retained an unrelated unused FindWindowW import warning. A separate
in-memory disposable RSA-2048 pair exercised round-trip validation. In one run sealing
1,913 bytes produced 2,339 bytes in 4.83 ms. A synthetic buffer of 20 MiB minus 1,024 bytes
produced 20,970,922 bytes in 12.51 ms. These are individual timings for wrapping and
encryption only. They exclude helper hashing, scanning, serialization, dialog and disk I/O.
No end-to-end latency or frame-time claim follows.

Phase 4 adds [offline scoped replay](FLIGHT-REPLAY.md) for maintainers.
