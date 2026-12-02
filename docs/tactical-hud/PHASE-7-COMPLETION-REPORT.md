# Tactical HUD Phase 7 completion report

Phase 7 adds an experimental SteamVR compositor path to the combined FrameShift Preview. The Windows and Linux builds use the existing Tactical HUD supervisor and a common OpenVR adapter. Desktop remains the default presentation. Source is private on `2.0.0`. The packages use `1.0.1-preview.7` and commit `7fc06a5e1facabe94bf0ba4ce8ae34c7aaaceac6`. [Private 2.0.0 branch](https://github.com/Domo1702/frameshift-command/tree/2.0.0) · [Setup and compatibility](PHASE-7-IMPLEMENTATION.md)

## Baseline and feasibility

The starting commit was `924a612`, with the Phases 0–6 renderer, production scene, Smart HUD Visibility and Elite Intel integration. The Phase 6 report records the outstanding actual gameplay and microphone checks. Baseline verification passed 4,487 frontend and 396 Windows Rust tests. The earlier, separately named technical proposal was unavailable. The checked-in architecture, completion reports, IPC contract and approved mockups informed the implementation. [Phase 6 report](PHASE-6-COMPLETION-REPORT.md)

Valve OpenVR 2.15.6, commit `0924064316de3effbcd1acf1e309182a2deb1c05`, supplies the pinned application header and x86-64 loaders. The Windows probe loaded the packaged DLL and detected a registered but inactive SteamVR installation. A deterministic mock tested independent overlays and visibility behavior. Physical compositor rendering, headset fit and Linux/Proton scene identity remain unverified. [Pinned SDK inventory](../../native/tactical-hud/vendor/openvr/README.md) · [OpenVR release](https://github.com/ValveSoftware/openvr/releases/tag/v2.15.6)

| Area | Status |
| --- | --- |
| OpenVR discovery, initialization and ownership | Implemented and verified for build, inactive-runtime detection and mock paths. Runtime initialization is attempted only for a VR target with a registered, running SteamVR server. Successful live initialization and handle ownership require a headset acceptance run. |
| Windows and Linux graphics | Both platforms use Valve's software-memory overlay submission through the native helper. Dirty straight-RGBA8 tiles are sent independently. D3D11 and GLX continue to serve the desktop overlay. Direct GPU texture submission and multi-GPU handling are deferred. |
| Spatial transforms and centre guard | Implemented and mock-tested. Uses head-relative or seated matrices, angular width converted to metres, a conservative centre exclusion zone, angular collision checks, and up to four independent read-only handles. Actual cockpit readability and comfort remain pending. |
| VR settings, calibration and profiles | Implemented and verified with browser and mock fixtures. The offline editor covers per-panel angle, width, distance, roll, opacity, visibility, symmetric placement, bounded profile storage and JSON import/export. In-headset calibration preview labels its artwork as demo. Seated reference is ephemeral and invalidated by recenter and restart. |
| Desktop/VR target and shared visibility | Implemented with native and mock verification. Desktop, VR, Automatic, Both and Disabled share a single authoritative scene. VR checks the scene PID, matching live session, headset/pose, dashboard and existing visibility gates. An unconfirmed scene stays hidden. |
| Mining, Exobiology, Combat and Adaptive | Existing production cards feed left and right spatial handles without duplicating activity engines. One transient and an optional information strip are mapped. Dedicated in-headset typography, biological compass and headset-specific profiles still need design and hardware acceptance. Exterior on-foot Odyssey VR stays suppressed. |
| Notifications and Elite Intel | Existing single-owner speech path remains in use. The FrameShift console can select a target and report VR state. Paired natural-language VR actions are deferred pending the Elite Intel adapter contract. |
| Recovery, diagnostics and compatibility | Mock and native desktop checks cover gate loss, incomplete state, dashboard, tracking, submission failure and retry. The settings report scene, headset tracking, seated reference and upload time. Direct OpenXR, unverified translation layers and Linux without a usable X11 game tracker are outside the verified path. |

## Code, data and licensing

- Added `openvr_runtime.cpp`, the spatial renderer and mock tests in `native/tactical-hud`, and the pinned upstream SDK files. Modified the platform game identity readout and managed helper protocol. Overlay keys are stable per panel and input is disabled.
- Added the VR IPC types and helper status parser in `src-tauri/src/tactical_hud_vr.rs`. Extended the existing stream with `VrFrame`, `VrGate` and `VRSTATUS`. The same parent heartbeat and process lifecycle apply. [IPC contract](OVERLAY-IPC-PROTOCOL.md)
- Added the Virtual reality settings, persistence, offline preview and local console integration. The preferences add a validated field in the existing Tactical HUD settings. Existing layout and game data remain in place. Calibration poses are session-local. The adapter uses the existing database schema and leaves gameplay controls to Elite Dangerous.
- The BSD-3-Clause OpenVR licence is packaged as `tactical-hud/OPENVR-LICENSE.txt`. The independent helper uses the supplied loader and user-installed SteamVR. [Licence details](LICENSING.md)

The private comparison lists all added and modified source, tests, build configuration, documentation and vendor files. [Phase 7 file inventory](https://github.com/Domo1702/frameshift-command/compare/924a612...7fc06a5e1facabe94bf0ba4ce8ae34c7aaaceac6)

## Verification

- TypeScript, ESLint, Rust formatting and Windows Clippy passed. Vitest passed 4,487 tests across 119 files. The Windows browser run passed 267 tests, including the full-width VR editor at the minimum window width and profile persistence without a headset.
- Windows passed 397 Rust tests with 12 ignored, the native transport check and the VR mock. The mock verified yaw, translation, angular width, centre exclusion, overlap, colour conversion, texture reuse, open dashboard, tracking loss, scene mismatch, calibration/reset and submission failure. The extracted Windows installer contained the pinned OpenVR DLL and its license. A real loader probe reported that the registered SteamVR runtime was inactive.
- The packaged Windows app verified that VR only suppresses desktop output while SteamVR is inactive, Automatic restores it, and Desktop only disconnects the VR adapter. The same package passed the Adaptive, Mining, Exobiology, Combat and Elite Intel synthetic-journal checks and exited cleanly.
- Desktop Windows samples reported 6.2–7.2 ms frames, 59–95 ms acknowledgement and 47–49 MiB for the helper. Native VR frame pacing, GPU overhead, HMD latency and comfort require an active compositor and headset.
- Linux passed 398 Rust tests with 13 ignored, both native CTest checks, and headless X11 transport. Inspection verified the OpenVR loader and full license in the DEB, RPM and AppImage. The extracted AppImage's helper loaded the SDK and reported the expected unregistered runtime on CI. One X11 desktop sample reported a 36.2 ms acknowledgement, 98.6 ms hide report, a 44.1 ms frame and 87 MiB for the helper. [Private Linux verification run](https://github.com/Domo1702/frameshift-command/actions/runs/46981510809)
- The first Linux browser run passed 266 of 267 cases, including all VR cases. The Outfitting Components portrait table-width assertion failed. A repeat on the same source was still in progress when this report was prepared. [First run](https://github.com/Domo1702/frameshift-command/actions/runs/46981511083) · [Repeat run](https://github.com/Domo1702/frameshift-command/actions/runs/46984467292)

The screenshot shows the offline angle map for the default layout in the packaged Windows app with SteamVR inactive. [Packaged spatial editor preview](screenshots/phase-7-vr-settings.png)

## Private installers

The four installers are published together in the private repository. The README on `2.0.0` links to the Windows EXE and Linux DEB, RPM and AppImage. The release includes the package SHA-256 values. Matching local files and receipts are in `.tools/preview/delivery/Tactical-HUD-Phase-7/`. [Private installers](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase7)

## Remaining acceptance

A physical headset and a live SteamVR session are needed for actual compositor texture, transparency, performance and comfort testing. Perform the Windows and Linux/Proton runs separately. Verify identical SteamVR and X11 process identity on Proton before claiming that configuration. Retain the experimental designation until these checks pass. [Physical acceptance procedure](PHASE-7-IMPLEMENTATION.md#physical-acceptance)

For Phase 8, use those hardware runs to establish a compatibility matrix and compare the raw texture path against measured frame pacing and CPU/GPU overhead. Use the same sessions to validate readability and tune spacing before adding headset-specific presets. Confirm the peer contract for natural-language VR actions before enabling them.
