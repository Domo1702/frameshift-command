# Tactical HUD Phase 0 completion report

The [mockup artwork update](MOCKUP-ARTWORK.md) describes the current layout and shared rendering path. This report records the original Phase 0 acceptance run. The preview screenshots show the current artwork.

**Implemented and awaiting platform and gameplay acceptance.** This checkout integrates the opt-in Tactical HUD into FrameShift Command Preview. Windows rendering, IPC and the desktop app flow were verified with controlled fixtures. Linux X11 source and internal packaging integration are present. Linux build and Proton gameplay verification are pending.

## Repository and design

Repository Domo1702/frameshift-command. Local branch feature/tactical-hud-prototype is based on current preview commit 07322b07a182a9ca11ccbf521119fa9cff69dd86. Initial baseline checks ran at d2011890e42fa242d7e52cfdf643e421b32a0cbb. The fetched preview tip added only Linux icons and its bundle configuration. Master and the separate Elite Intel branch were left untouched. Work stayed local and the Windows package is for internal testing.

The React UI and native C++20 helper consume a common scene model. Rust supervises the renderer, validates presentation frames, binds the overlay to a matching game session, and reuses the live journal watcher for visibility. SQLite remains the settings store. The Windows helper uses D3D11, DirectComposition, Direct2D and DirectWrite. The Linux implementation uses OpenGL/GLX, XShape input regions, XRandR monitor geometry and a connected Unix socket pair. Windows uses process-inherited private pipes. The future Elite Intel and VR adapter boundaries are documented in [Architecture](ARCHITECTURE.md) and the [IPC protocol](OVERLAY-IPC-PROTOCOL.md).

The settings UI has four independent set-ups, panel dragging and keyboard movement, theme and notice settings, saved layout profiles, versioned import and restore actions. The center remains reserved for the game's view. All four layouts explicitly mark demo values. Desktop test mode and real game tracking use separate eligibility inputs.

## Preview evidence

These are cockpit previews captured from the FrameShift app in a browser. The four concept plates in the technical proposal guided the panel scale and location. The cockpit illustrations were generated for this feature.

- [Mining](screenshots/mining.png)
- [Exobiology](screenshots/exobiology.png)
- [Combat](screenshots/combat.png)
- [Notifications](screenshots/notifications.png)

## Verification and regression testing

| Check | Result |
| --- | --- |
| Baseline frontend build | Passed |
| Baseline frontend unit suite | 764 passed and one combat asset SHA-256 check failed |
| Baseline Rust core | 153 passed and one ignored |
| Final frontend production and Preview builds | Passed |
| Final TypeScript unit suite | 771 passed, with the same combat asset SHA-256 failure as at baseline |
| Final Rust preview suite | 165 passed, zero failed, two ignored |
| CMake native parser tests | 1 passed |
| Focused Playwright HUD and Settings navigation | 4 passed. Includes mode switching, menu suppression and restoration, drag, profile save and reload |
| Full Playwright on the configured port | 258 passed, one Powerplay notice assertion timed out. The same case passed three of three focused reruns on both the feature and clean preview checkout |
| Windows compositor fixture | Hardware DirectComposition presented. Alpha, pixel transparency, underlying hit test and foreground focus passed |
| Windows helper IPC smoke | Demo presentation, invalid/oversized/versioned command rejection, acknowledgements, suppression and heartbeat timeout passed |
| FrameShift Preview Windows smoke | Default opt-in, actual native test start, menu suppression/restoration, emergency latch and resume, manual restart, automatic crash recovery, preference persistence and clean shutdown passed |
| Windows tracked journal fixture | Independent synthetic window detected. The existing watcher reported station services, suppressed the renderer, restored when eligible, and invalidated eligibility at journal Shutdown and window close |

The combat hash assertion is from CombatShipArt.test.tsx at line 25 and is outside the HUD delta. The Windows smoke tests used an isolated application data folder. The tracked case used synthetic files and a synthetic window. None of these checks constitutes gameplay acceptance.

## Performance samples

Single samples on a Windows x64 workstation with AMD Ryzen 7 7700X. The installed graphics adapters included an NVIDIA RTX 4070 Ti SUPER and AMD Radeon Graphics. The trace did not identify which device served each frame. The compositor pixel fixture was 640×360. Runtime samples used the default desktop test monitor and the internal app profile.

| Sample | Result |
| --- | --- |
| Direct helper frame time | 9.44 ms |
| Direct helper acknowledgement | 40.60 ms |
| Direct hide command to hidden status report | 130.22 ms |
| Direct helper working set | 50 MiB |
| After heartbeat interruption | Exit reported roughly 1.5 s after the last test acknowledgement |
| Actual FrameShift application sample | 9.55 ms frame, 62.10 ms acknowledgement, 49 MiB renderer working set |

The renderer presents on changed content or geometry and idles when hidden. These samples do not establish sustained latency percentiles, CPU or GPU utilization, or game FPS impact. Those acceptance measurements need controlled gameplay runs.

## Build artifacts and licensing

- Internal Windows x64 package in .tools/preview/delivery/FrameShift Command Preview - Tactical HUD Phase 0 - x64.exe.
- SHA-256 73B50FD76A2EFDA55E9049D5AB0F4BEB4319A8BEE68546DD057704C54AF7D8A8.
- Windows helper in .tools/tactical-hud/bundle/frameshift-tactical-hud.exe. The NSIS script contains the helper and Third-Party Notices install and removal entries. The built application and staged helper were exercised directly. Installer execution and uninstall are manual acceptance checks.
- No dependency packages were added to package-lock.json or Cargo.lock. Windows headers and libraries were built with Windows SDK 10.0.26100.0 and MSVC 19.44.35229. Runtime imports resolve to Windows system DLLs. The inherited NSIS 3.11 toolchain has its own copying terms, including the existing LZMA module linking exception. The Linux build declares installed graphics libraries. Record the exact distro licenses and versions when producing the first .deb. [Licensing inventory](LICENSING.md)

## Files added

- native/tactical-hud contains the CMake project, protocol loop, platform abstraction, Windows and X11 backends, and the developer proof.
- src/lib/tactical-hud contains configuration, fixture reducer, scene placement, app store and unit coverage.
- src/components/tactical-hud contains the Settings views, interactive presentation and styling.
- src-tauri/src/tactical_hud.rs and tactical_hud_desktop.rs contain the Rust validation, real visibility rules and process supervisor.
- public/art/tactical-hud contains the four original cockpit scene plates.
- scripts/build-tactical-hud.mjs and scripts/build-preview-linux.mjs handle helper staging and Linux internal packaging. scripts/test-tactical-hud-native.mjs and scripts/test-tactical-hud-app.mjs exercise the Windows helper and integrated app.
- tests/ui/tactical-hud.spec.ts covers the browser interaction. docs/tactical-hud contains the design and acceptance manual, report and reference screenshots. THIRD-PARTY-NOTICES.txt is the package notice.

## Files modified

- App.tsx and Settings.tsx mount the controller and add the experimental settings section.
- desktop.rs, journal.rs and lib.rs wire the new supervisor into existing lifecycle, preferences and journal observation. The Linux default directory uses the existing Journal Connection workflow.
- package.json and tauri.preview.conf.json stage the renderer and notices through the Preview build.
- tests/ui/sidebar.spec.ts now expects the new Settings entry while retaining the existing checks.

## Pending acceptance and next phase

- **Implemented, awaiting manual verification** — real Windows Elite Dangerous use, map and camera behavior, resize and Alt+Tab, mixed-DPI monitors, keyboard/mouse/HOTAS, shortcut conflicts, and internal installer install/uninstall.
- **Implemented in source, awaiting platform build and verification** — the Linux X11 renderer and .deb, Wine/Proton window identification, XShape/GLX behavior, compositor and monitor support and distro-specific licenses.
- **Unsupported for Phase 0** — native Wayland, Gamescope combinations and exclusive fullscreen. Windows/Linux windowed and borderless are the intended environments. Menu gates cover documented statuses. Several game menus and external cameras have incomplete signals.
- **Deferred** — production gameplay telemetry, full automatic activity classification, full Elite Intel voice control and VR rendering.
- **Recommended next phase** — complete the two-platform acceptance matrix, capture in-game performance profiles and confirm supported menu coverage before connecting real gameplay data or voice actions. [Testing guide](TESTING-GUIDE.md)
