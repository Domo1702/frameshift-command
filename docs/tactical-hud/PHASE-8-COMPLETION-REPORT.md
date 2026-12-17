# Tactical HUD Phase 8 release-readiness report

**NO-GO for public production.** The combined `2.0.0-rc.1` build is staged for private owner review and controlled testing. Windows and Linux remain separate acceptance targets. SteamVR and Elite Intel pairing retain their experimental or limited classifications. Source and build snapshots are private. Package source `353b661eee17b5752e81dd488e3a4489765927d9` is on the sole development branch, `2.0.0`. [Candidate files](https://github.com/Domo1702/frameshift-command/releases/tag/untagged-7c1a3809051ef551ed81) · [Installation and support guide](PHASE-8-IMPLEMENTATION.md)

## Baseline and architecture

The baseline was `4020fdf` with the Phase 0–7 code and Phase 7 packages. Phase 7's same-source Linux browser repeat completed successfully after its report was delivered. Before changes, Vitest passed 4,487 tests and the scoped Windows browser run passed 14. The Windows native desktop probe reported 46.1 ms frame acknowledgement, 124.0 ms hidden-status report, 4.23 ms sample frame work and 45 MiB working set. Open issue search returned none. Open PR #6 concerns an independent installer-builder proposal and remains separate. GitHub reported that this private development branch had no branch protection at inspection. [Baseline repeat](https://github.com/Domo1702/frameshift-command/actions/runs/46984467292) · [Open build proposal](https://github.com/Domo1702/frameshift-command/pull/6)

The audit followed the read-only journal watcher, SQLite replay and checkpoints, Rust activity and alert projections, Tauri bridge, scene generator, inherited renderer channel, and optional Elite Intel transport. The platform helper receives bounded scene and gate records. Game window trust, status freshness and mode remain upstream of desktop or compositor presentation. The helper owns independent local game-window and SteamVR conditions. The HUD, operations alerts and speech share upstream gameplay facts. Existing development notes and the phase reports supply the reviewed historical evidence. [Architecture](ARCHITECTURE.md) · [Phase-by-phase acceptance](CONSOLIDATED-ACCEPTANCE-MATRIX.md) · [Source changes](https://github.com/Domo1702/frameshift-command/compare/4020fdf...353b661eee17b5752e81dd488e3a4489765927d9)

- **Emergency hide.** Ordinary frames, gates and transient updates no longer release the helper latch. A hide request can follow an in-flight frame and the helper hides both outputs before acknowledgement. An explicit resume still requires a subsequent eligible gate. Renderer restarts preserve the parent latch. The input thread discards queued frames when its channel closes. Hidden desktop ticks skip artwork-list copies.
- **Code integrity.** The overview uses the resolved Adaptive HUD layout. The existing Outfitting regression now waits for resized geometry before asserting the same width limits. The dormant stable updater dependency was upgraded with its matched web package, and the Preview keeps update installation disabled. The Rust bridge still has hand-maintained HUD status mirrors to consolidate with generated bindings in follow-up work.
- **Data integrity.** The schema stays at version 6. The patched SQLite client explicitly retains checked unsigned integer conversion for stored journal offsets. Upgrade and rollback of an isolated Phase 7 database preserved the checkpoint, 11 rows, independent desktop/VR preferences and journal file bytes. Both old and new SQLite backup commands passed integrity checks. Existing unit and packaged evidence covers mining refinement and sale attribution, geospatial and biological sample gates, combat scan stages and rewards, replay deduplication, and an Adaptive defence interruption. [Telemetry capabilities](TELEMETRY-CAPABILITY-MATRIX.md)

## Automated and packaged evidence

| Check | Result |
| --- | --- |
| Frontend | 4,487 Vitest tests. TypeScript, ESLint, formatting and npm audit passed on the candidate workflow. Exact-candidate Linux CI passed all 267 browser cases. The final Windows run passed 266 cases on the first attempt and one Engineering Planner case on retry. The two cases that failed in the prior fresh Windows run, Ships Studio and System Search, passed when repeated individually. |
| Rust | Windows 397 passed, 12 ignored. Windows Clippy passed with warnings denied. Linux 398 passed, 13 ignored. Rust formatting and Linux Clippy also passed. |
| Native renderer | Windows and Linux protocol and OpenVR mock cases. Windows smoke asserted that eligible frames stay hidden during the latch and that explicit resume requires an eligible gate. The corrected headless X11 run passed the same visibility, gate and timeout checks. |
| Windows packaged app | Installer extraction verified the x64 helper, pinned OpenVR DLL and full licence, and found no separate source, debug or profile files. The app passed synthetic live telemetry, Mining/Exobiology/Combat, Adaptive HUD, runtime restart, VR-only suppression and Automatic fallback with SteamVR inactive, redacted support report review, and Elite Intel synthetic socket and single speech routing. The renderer and app exited cleanly. |
| Windows database and upgrade | The exact extracted Phase 7 and RC apps read a temporary Preview identity in sequence. Both backups, the candidate database and the rolled-back profile passed integrity or equality checks. Installation into an existing Windows user account and uninstallation remain manual checks. |
| Linux packages | Ubuntu 22.04 CI installed the DEB, ran its installed native helper self-test and compared the installed OpenVR loader and licence with the pinned SDK. RPM contents were inspected. The extracted AppImage passed its helper test and returned the expected unavailable SteamVR state on CI. |
| Windows build pipeline | The separate private natively hosted Windows build produced and inspected the installer from the same runtime source. The staged final EXE was rebuilt and verified locally from the exact candidate commit. |

[Exact-source checks](https://github.com/Domo1702/frameshift-command/actions/runs/47077416153) · [Linux build](https://github.com/Domo1702/frameshift-command/actions/runs/47077414595) · [Windows build workflow for the unchanged runtime source](https://github.com/Domo1702/frameshift-command/actions/runs/47073833434)

## Performance and recovery

Windows controlled measurements used Windows 11 build 26300, Ryzen 7 7700X, and an RTX 4070 Ti SUPER with driver 32.0.16.2147 at 2560×1440 and 165 Hz. The native stand-in reported a 30.0 ms emergency acknowledgement, 124.0 ms ordinary hide-status report, 4.96 ms frame work and 45 MiB working set. The final packaged demo sample reported 6.79 ms frame work, 61.1 ms acknowledgement and 48 MiB. A synthetic journal append was observed in the notification queue after 202.4 ms, including the watcher and polling interval. The processor's separate measurement was 0.136 ms. The queue observation exceeded the proposed 100 ms response target in that fixture. These are individual software measurements. The headless Linux probe recorded 44.2 ms frame acknowledgement, 93.9 ms ordinary hide report, 12.1 ms emergency acknowledgement and 84 MiB. Its first software-GL draw took 670 ms. The result is a startup sample from Xvfb/Mesa.

The 30-minute Windows stand-in soak processed 5,059 heartbeats and 505 show/hide transitions with 45–49 MiB working set and a 98.3 ms worst acknowledgement. Two process samples recorded 22–23 threads and 391–393 handles. At 27.3 minutes the helper had accumulated 6.72 CPU seconds, about 0.41% of one logical CPU. The final package helper checksum matched the binary used in the soak.

The helper recovered from a forced exit, and a renderer restart left the emergency latch set. The first Linux preflight missed its first visible status. The corrected X11 test renews the lease while waiting for the first present, and explicitly uses software GL with a bounded thread pool. The corrected test passed before the final Linux packaging step. Actual game median and 1% low FPS overhead, GPU time and VR compositor performance need a controlled game session. The desktop targets remain 2% for median FPS regression, 5% for 1% low regression, and 150 ms for mandatory hide after receipt of the relevant state. The two-hour mixed and eight-hour soaks remain open. Track actual SteamVR compositor frame timing and dropped/reprojected frames on each verified headset. [Physical acceptance procedure](PHASE-7-IMPLEMENTATION.md#physical-acceptance)

## Security, privacy and licences

- The native renderer channel is private, bounded and versioned. The helper loads OpenVR only from its executable directory and recognises the game via the existing platform session tracker. Existing keyring credentials, provider consent and preview data boundaries remain in force. The existing Elite Intel WebSocket remains explicit opt-in, loopback-only, bounded and gated by registration. The local action console still requires confirmation for write actions. A peer pairing contract and physical voice acceptance remain pending. [IPC contract](OVERLAY-IPC-PROTOCOL.md) · [Elite Intel contract](../ELITE-INTEL.md)
- The support report is allowlisted by field. It includes versions, coarse platform data, renderer lifecycle and state, notification/telemetry counters, event classifications, and recent Adaptive decisions. It keeps identifiers, paths, exact event times, payloads, private messages, credentials, command arguments and audio out of the export. Users can inspect the exact JSON before downloading.
- RustSec found 16 vulnerabilities before the refresh and zero after it. Patched versions include rusqlite 0.41.1, libsqlite3-sys 0.39.1, Tauri updater 2.14.1, zip 9.9.0, rustls 0.23.47 and the URL/certificate dependencies. Tokio and Rustix soundness warnings were also resolved. Linux still resolves glib 0.18.5 through the existing GTK stack, which carries a separate soundness warning. Maintainer warnings remain for chrono, proc-macro-error and the existing Linux zbus/zvariant family. The RustSec advisory report distinguishes those warnings from the vulnerability count. [RustSec](https://rustsec.org/) · [glib advisory](https://rustsec.org/advisories/RUSTSEC-2024-0429.html)
- The CycloneDX inventory covers 458 npm, target-resolved Cargo and OpenVR entries. The notice archive includes 790 files with exact upstream source links. Thirteen dependency entries have declared licensing or a source reference without a separate notice file in the local distribution. OpenVR ships with the full BSD-3-Clause notice. Fonts and approved reference assets retain their recorded provenance. The archive identifies MPL-covered dependencies and their source versions. Review attribution completeness and distribution obligations with the owner before public release. [Vendor licensing inventory](LICENSING.md) · [Mozilla Public License §3](https://www.mozilla.org/en-US/MPL/2.0/#responsibilities)
- The package uses the published journal/Status interface, visual output and limited process/window identity. The review found no game hooks, simulated gameplay inputs, or game asset extraction in the Tactical HUD additions. Frontier owns the game’s compatibility and third-party use policies. [Frontier moderation and automation guidance](https://customersupport.frontier.co.uk/hc/en-us/articles/25580652532764-Moderation-Support-Guide) · [Player Journal manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf)

## Internal artifact receipt

The package manifest records the SHA-256, byte length, architecture, build source and build time. Package hashes were checked against the locally staged copies. Windows Authenticode status is unsigned. Linux packages have release SHA-256 receipts and no detached release signature.

| File | SHA-256 |
| --- | --- |
| Windows x64 EXE | `5b4b91a966aea05aaa03e8334063f4b05cadd0efd93fd3f380e8103e7a5918e6` |
| Linux x86-64 DEB | `3823599a2b2b717aebac065a5d9e1fe35b4120611b90bcd9dba6504690c2f9ed` |
| Linux x86-64 RPM | `e3afb98f3613903e0e0aaa7c4621e7429f195d0f35f86177d039f2ea725009d5` |
| Linux x86-64 AppImage | `8654ee50b0dd9a4c6524c1597a32cc20509d80ec75097264682365c065461f61` |

[Owner review draft](https://github.com/Domo1702/frameshift-command/releases/tag/untagged-7c1a3809051ef551ed81) · [Private `2.0.0` source](https://github.com/Domo1702/frameshift-command/tree/2.0.0)

## Quality gates and next acceptance

| Gate | Classification | Evidence or blocker |
| --- | --- | --- |
| Architecture | ImplementedAndVerified | Shared telemetry and activity decisions. Separate desktop and VR transport gates. Controlled restart and crash isolation. |
| Data integrity | ImplementedAndVerified for controlled cases | Migration, checkpoint and preview data round-trip. Live trip, payout and crew comparisons still need acceptance. |
| Functional stability | ImplementedAndVerified for controlled cases | Emergency, Adaptive and regression outcomes above. Game modes with unreported menus still require manual coverage. |
| Security | PartiallyImplemented | Patched lockfiles and allowlisted diagnostics verified. Review the Linux GTK finding and paired Elite Intel trust scope. |
| Windows / Linux platform | ImplementedAwaitingManualVerification | Builds and controlled tests above. Live Windows and Proton/XWayland, scaling, foreground, and coexistence checks remain. |
| SteamVR and Elite Intel | ImplementedAwaitingManualVerification | Mock and inactive-runtime fallback evidence. Real compositor, comfort, headset family coverage, adapter audio and new peer actions remain blocked. |
| Performance | PartiallyImplemented | Controlled samples and resource checks. In-game benchmark matrix and long mixed soaks pending. |
| Distribution | PartiallyImplemented | Candidate installers, hashes, extraction and isolated upgrade. Signing, real install/uninstall and rollback across supported distros pending. |
| Licensing | PartiallyImplemented | Notices and SBOM assembled. Full distribution and attribution review remains open. |
| Documentation | ImplementedAndVerified | Setup, troubleshooting, compatibility, beta checklist, upgrade and recovery instructions, and this report. |
| Owner approval | Blocked | Owner must approve exact version, supported scope and public distribution separately. |

Proposed beta scope starts with desktop Windowed/Borderless on controlled Windows and Linux X11. Treat Proton/XWayland, mixed voice and VR scenarios as explicit compatibility tests. Prioritise actual menu and emergency visibility, retained ledger audit, supported hardware, frame pacing and release signing before any public approval. [Tester and triage guide](PHASE-8-IMPLEMENTATION.md#controlled-beta-and-issue-triage)
