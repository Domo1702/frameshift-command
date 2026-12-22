# Platform support and acceptance test guide

## Windows

Use the internal x64 Preview package and the supported edition of Windows with WebView2. Enable borderless or windowed gameplay. The helper uses a per-monitor-aware, nonactivating, click-through Win32 window and a D3D11/DirectComposition surface with premultiplied alpha. It enumerates desktop windows, checks the owning game executable and binds the visibility decision to process creation time. The renderer follows the physical client area. Exclusive fullscreen may bypass desktop composition and is outside support.

CMake builds the default executable and the optional frameshift-tactical-hud-probe target. On Windows the probe verifies a known backing pixel, an alpha-blended pixel and an untouched pixel, and checks WindowFromPoint and foreground focus against its fixture. The managed smoke exercises IPC version checks, command rejection, message size, rendering, hide and heartbeat timeout. The WebView2 application smoke uses a fresh temporary profile and covers the actual desktop control path. Use **node scripts/test-tactical-hud-app.mjs** from the checkout after an internal build. Add **--journal-fixture** after building the optional probe to exercise real watcher signals with a separate synthetic target and throwaway journal files.

For the 2.0.1 hotfix run `node scripts/test-tactical-hud-localisation.mjs` after the combined
Windows Preview build. It uses isolated profiles and checks all six application languages,
activation, switching language while running, restart with saved non-English settings, localized
marker artwork, production marker rejection, artwork retry, diagnostic refresh and renderer startup
failure/recovery. Run the existing native smoke with `--journal-fixture --readiness-fixture`
and the intelligence/VR fixtures when available.

## Linux X11

Use a desktop X11 session running an active compositor, OpenGL with a direct GLX RGBA visual, the XShape input extension and installed X11 fixed fonts. XRandR monitor information supplies the test monitor geometry. The native helper follows the Wine/Proton client geometry, checks the window class and can corroborate title with Steam app ID or local process information. A process start check binds the window to the journal session. Steam and Flatpak Proton journal candidates are resolved through FrameShift's existing Journal Connection workflow. Use its directory picker for custom prefixes and library paths.

For a Debian-family host, install libwebkit2gtk-4.1-dev, build-essential, cmake, libgl-dev, libx11-dev, libxext-dev, libxrender-dev, libxrandr-dev and standard Tauri packaging tools. Install an X11 compositor and xfonts-base if the distribution does not already supply them. Run **npm run desktop:preview:linux** and inspect the built .deb with **dpkg-deb --info** and **dpkg-deb --contents**. Confirm the helper and notices are present. Verify the actual linked libraries with **ldd** and record distribution package versions and corresponding copyright files from /usr/share/doc. The Windows-focused WebView2 smoke is separate from Linux gameplay verification.

## Wayland investigation

Phase 0 detected Wayland and reported it as unsupported. The X11 backend now runs on a Wayland session through XWayland (experimental): it needs the game in the same XWayland server, as Proton runs it by default, and is refused only when no X11 display exists. A layer-shell client can request an edge and an empty input region where those protocols are available. That approach does not provide the other game's desktop position or reliable focused/minimized state. Native xdg-shell does not expose global coordinates for cross-client positioning. XWayland is a plausible future starting point for a game and overlay in the same X server. GNOME and KDE require compositor-specific capability testing, especially for focus and placement. Gamescope may put the game inside a nested or separate XWayland server. Its window geometry and visibility must be verified for each supported mode. No compositor security settings should change for Phase 0. [Wayland xdg-shell](https://gitlab.freedesktop.org/wayland/wayland-protocols/-/blob/main/stable/xdg-shell/xdg-shell.xml), [layer-shell protocol](https://github.com/swaywm/wlr-protocols/blob/master/unstable/wlr-layer-shell-unstable-v1.xml), [Valve Gamescope](https://github.com/ValveSoftware/gamescope)

## Gameplay acceptance matrix

Run the following on Windows and at least one Linux X11 and Steam Proton configuration. Use 1920×1080, 2560×1440, 3840×2160, 3440×1440 or a comparable ultrawide, and two monitors with mixed scaling. Record the OS, driver, compositor and scaling, game graphics settings, refresh rate and present mode. Capture test evidence with a fixture account or redacted HUD-only crops.

- [ ] Fresh install starts with Tactical HUD off. Enable it, start the helper and verify layout and accent persist after clean app restart.
- [ ] Run desktop test mode and switch through all four activities. Trigger several events and verify fixture tagging, history, expiry, deduplication and maximum stack size.
- [ ] In the real borderless game, check each activity. Verify compact angular panels, a clear central view and unobstructed native targeting and instruments.
- [ ] Confirm keyboard, mouse and HOTAS input reach the underlying game. Check that starting, moving, resizing and hiding the overlay leave game focus predictable.
- [ ] Move and resize the game, minimize and restore, Alt+Tab, change monitors and move between different DPI scales.
- [ ] Open and close galaxy map, system map, station services, cockpit panels, chat, FSS, DSS, Orrery and Codex. Verify immediate concealment and restoration with the previously requested mode.
- [ ] Check hyperspace, SRV, exterior on foot, taxi, multicrew, Escape, external camera, death/rebuy and main-menu states. Record which contexts report distinct state and verify the emergency fallback.
- [ ] Disconnect or corrupt a fixture Status.json and reconnect. Close and relaunch the game. Verify old journal session data cannot reactivate the overlay.
- [ ] Test emergency keyboard shortcut conflicts against existing FrameShift shortcuts, game bindings and desktop grabs. Check manual hide and explicit resume.
- [ ] Terminate the helper during a test. Verify bounded recovery and continued FrameShift and game operation. Close FrameShift and check the helper exits.
- [ ] Compare overlay-on versus overlay-off CPU, GPU, renderer memory, game average and 1% low FPS. Use repeated fixed-length runs with a reproducible scene and matching settings. Measure IPC and visibility latencies from monotonic timestamps separately.

Current automation, fixture measurements and remaining hardware gates are in the [completion report](PHASE-0-COMPLETION-REPORT.md).

## Phase 1 manual gameplay acceptance

Use the internal combined Preview on Windows and on Linux with Proton under a compatible X11 compositor. Select the real journal directory and enable Tactical HUD. Keep explicit desktop test mode for synthetic demonstrations.

| Scenario | Record evidence |
| --- | --- |
| Connect with the game already running | Confirm game-window discovery, matched journal session and production provider. Observe that startup history produces no transient notices. |
| Trigger supported events through normal play | Compare one inventory, navigation, safety or mission notice to the reported journal fields and timing. Check priority color, aggregation and expiry. |
| Open a suppressed interface | Check galaxy map, system map, services and scanner behavior. Confirm continued local history and no queued flood on return. |
| Restart each component independently | Test stopping and restarting only the overlay, restarting FrameShift, and starting a new game session. Note whether stale transients return or an extra helper stays running. |
| Check settings and privacy | Change a category and duration. Test the streamer setting and optional local history persistence. Enable a supported local voice if available and check expiry and cancellation. |
| Validate deployment | Install the appropriate internal package and check that the bundled helper runs. Confirm uninstall behavior and describe any compositor, scaling or suffix-specific issue. |

Record the FrameShift build, environment, display mode, ready/acknowledged times and observations. Keep real Commander identities and full journal content out of screenshots or exports intended for sharing. Capture a separate gameplay performance sample for sustained use.
