# Tactical HUD Phase 1 completion report

## Implementation and branch

Phase 1 adds a production telemetry and notification provider to the combined FrameShift Command Preview. Build source **c7e115e** is on **feature/tactical-hud-production-telemetry**, based on **2f3aa7d** on **feature/tactical-hud-prototype**. That base contains Phase 0 and the approved side-panel placement and HUD Upgrade changes. Phase 0 had controlled Windows acceptance and Linux packages, with actual Windows and Proton gameplay acceptance still pending. The stable source, shared Preview branch and separate Elite Intel integration branch were outside this change.

The production path reuses the existing read-only journal watcher, SQLite checkpoints, active Commander projection, visibility rules, native process supervisor, artwork painter and local voice queue. The new adapter adds a current-session state projection, a capability registry, normalized event receipts and bounded notification delivery and history. Separate replay and demo providers use explicit fixtures. Phase 1 preserves the Preview app identity and existing HUD layout profiles.

## Scope and acceptance

| Area | Status | Evidence or boundary |
| --- | --- | --- |
| Journal recovery, state, source freshness and deduplication | Implemented and fixture-verified | Incremental offsets, historical replay, same-time distinct events, session switch and game shutdown covered by the Windows and Rust tests. |
| Live provider, notification routing and visibility | Implemented and Windows fixture-verified | Controlled journal append, production queue, menu suppression, history and renderer resynchronization. |
| Catalogue and capability classifications | Implemented for audited inputs | Direct, derived and sampled readings carry source and freshness. Unsupported records and missing values are omitted. See the [capability matrix](TELEMETRY-CAPABILITY-MATRIX.md). |
| Settings, history, presets and privacy | Implemented and fixture-verified | Includes saved Custom rule sets, visual controls, category gates, history filtering, dismissal and optional local persistence. Browser tests cover saved presets and layout behavior. |
| Optional voice | Implemented at the scheduler boundary | Tests cover eligibility, opt-in, redaction and cancellation. Listening acceptance with a configured Windows provider is pending. Linux retains the existing provider availability behavior. |
| Demo and development replay | Implemented | Five bundled, synthetic scenarios, with time scaling, stepping, pause and reset. The existing cockpit previews stay separate. |
| IPC and Elite Intel | Implemented and fixture-verified for the overlay | Private protocol v2 remains the native transport. Phase 1 adds a revisioned application boundary and documents the future Elite Intel adapter. Existing Elite Intel page integration remains on its documented protocol. |
| Linux packaging, telemetry and managed IPC | Implemented and verified on Ubuntu 22.04 | The Linux Rust suite, headless GLX/X11 managed smoke, CTest and all three package-content checks passed. |
| In-game manual testing | Awaiting gameplay acceptance | Windows and Linux Proton need real sessions covering supported notices, menus, Alt+Tab, renderer restart, and installer installation and removal. |
| Platform exclusions | Unsupported | Exclusive fullscreen, native Wayland and native VR are outside this Phase 1 runtime. |
| Later activity intelligence | Deferred | No continuous enemy telemetry, payout predictions, full activity detection or tactical automation. |

## Changed areas

- Added Rust telemetry and notification modules, frontend production models and scene builder, and sanitized replay scenarios.
- Extended shared journal ingestion, native supervision and frame validation, the existing voice scheduler adapter, and settings, replay and diagnostics views.
- Updated native texture opacity for short, renderer-side notification fades on Windows and X11.
- Added source references, capability and implementation documentation, automated regressions and a packaged-code desktop smoke. No npm or Cargo dependencies were added. Existing approved icon and font resources are reused. [Licensing inventory](LICENSING.md)

## Windows verification and sample measurements

| Check | Result |
| --- | --- |
| Frontend type checking and Preview build | Passed |
| Full frontend unit suite | 776 passed. The existing CombatShipArt source SHA-256 assertion failed at baseline and after Phase 1. Baseline recorded 774 passes. |
| Rust desktop Preview suite | 172 passed and two ignored, including the added Phase 1 and journal regressions. The local HTTP tests require loopback access. |
| Focused HUD browser suite | Four passed, including notification presets and existing Phase 0 layout coverage. |
| Full browser regression suite | 259 passed and two existing unified-notification assertions failed during the four-worker run. Both passed when rerun serially on Phase 0 and Phase 1. |
| Native C++ protocol suite | One passed on Windows. |
| Managed Windows helper | Passed protocol validation, rendering, hide and watchdog tests. Direct helper acknowledgement sampled 47.51 ms. |
| Packaged-code desktop fixture | Passed with temporary app data, a synthetic game window and journal files. Confirmed startup silence, material aggregation, native restart, menu suppression, retained history and clean exit. |

An idle Windows run measured 24 ms from journal append to first enqueue and 141.32 ms to the test observing the aggregated notice. The Rust reconciliation sample was 0.148 ms, renderer acknowledgement was 60.84 ms, the initial frame took 7.00 ms and the renderer working set was 48 MiB. Append-to-observation includes the file watcher, test polling and application work. A separate run alongside the browser suite sampled a 120.45 ms initial frame. Neither run measures the game's own write delay, sustained load, frame latency percentiles or in-game FPS.

- [Windows history screenshot from the fixture](screenshots/phase-1-notification-history.png)

## Linux verification and sample measurements

The private Ubuntu 22.04 build compiled the same Phase 1 implementation. Its 169 Rust tests passed with two ignored. The three additional local regression tests were added after the packaging source commit and passed in the Windows suite. The native CMake test passed. The GLX/X11 helper ran on an Xvfb display with an active test compositor and passed the protocol, drawing, visibility and watchdog checks. All three package inspections found the executable helper, and the helper extracted from the AppImage passed its self-test. [Private build evidence](https://github.com/Domo1702/frameshift-command/actions/runs/46266533547)

The headless helper sampled 37.26 ms to acknowledgement, 13.27 ms to the hidden status report, 325.92 ms for the first drawn frame and 86 MiB of renderer memory. This establishes headless functionality. Actual Proton composition and performance remain part of gameplay acceptance.

## Internal packages

Builds use the combined Preview installer configuration. The Windows x64 NSIS installer is under .tools/preview/delivery/Tactical-HUD-Phase-1. Its SHA-256 is 6c5fb78fe77cd42c5bcf0bf83b6e61287c964c29f6f8a8ab37548ec49e15245a.

The Linux x86-64 DEB, RPM and AppImage are delivered in the same internal folder. The build verified the executable helper in each package. GitHub’s archive digest and the per-installer SHA-256 checksums were verified during local staging. SHA256SUMS.txt in the delivery folder lists hashes for all four installers.

## Phase 2 handoff

Start Mining Intelligence from verified prospector composition and ship cargo snapshots. Test rock replacement, material identifiers, limpet inventory changes and instance transitions against manually captured, sanitized examples. Base any later estimates on explicitly identified inputs with visible provenance. Complete the Windows and Proton gameplay acceptance matrix before promoting the HUD beyond Experimental.
