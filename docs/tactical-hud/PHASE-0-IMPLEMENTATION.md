# Tactical HUD experimental preview

Open **Settings → Tactical HUD — Experimental**. All four cockpit previews work before enabling the runtime. The cockpit preview uses demo fixtures.

## Edit a layout

1. Choose Mining, Exobiology, Combat or Notifications above the cockpit preview.
2. Choose **Expand preview** to inspect the art at a larger size. Open **Layout editor** to adjust placement. Drag a panel or focus it and use the arrow keys. Shift increases the keyboard movement step.
3. Choose a preview resolution. Adjust theme, opacity, scale and individual panel visibility in the editor.
4. Use **Save current layouts** to name a profile for all four layouts. Restore an activity independently or reset all HUD preferences from the footer.
5. Import a version 1 HUD JSON file under 32 KiB. FrameShift enforces safe bounds and preserves the current opt-in. Preferences use the existing SQLite store and the browser's normal preview storage.

## Run the prototype

1. Under **Overview**, enable Tactical HUD and choose a requested mode.
2. Choose **Launch prototype test mode** to render the selected cockpit layout on the chosen desktop monitor. Use **Run scenario** or **Diagnostics** to change demo data.
3. Choose **Start** to track the game window. Connect the journal directory in FrameShift **Journal Connection** and use windowed or borderless mode.
4. Use **Simulated game menu** to exercise suppression in the preview and desktop test mode. Game-window mode uses actual journal and Status.json visibility signals.
5. Use **Stop** to close the helper. Disable Tactical HUD to stop it and retain saved layouts. **Emergency hide** is available under **Visibility**, with an optional global Ctrl+Shift+F1–F12 chord. **Resume when eligible** releases the latch.

The in-game prototype displays **DEMO DATA**. Combat data is a scan snapshot. Automatic mode follows demo activity and initially uses Notifications.

## Build and diagnose

- Windows with Rust MSVC, VS C++ tools, the Windows SDK, CMake and the Node dependencies. Run **npm run desktop:preview**. **npm run build:hud** builds and stages the helper for developer checks.
- Linux on a Debian-family X11 build host. Install Tauri WebKitGTK build requirements, CMake, a C++20 compiler, OpenGL and the X11, Xext, Xrender and Xrandr development packages. Run **npm run desktop:preview:linux** for the internal .deb. Pass **-- --all-bundles** to also build the .rpm and AppImage.
- Run **npm test**, **cargo test --locked --manifest-path src-tauri/Cargo.toml --features preview** and **npm run test:ui**. Run CTest from the HUD CMake build and **node scripts/test-tactical-hud-native.mjs** for the internal helper smoke.
- Check the process, current game state, last acknowledgement and renderer metrics under **Diagnostics**. A helper that fails after connecting gets up to two restarts per explicit start.

See the [mockup artwork and screenshots](MOCKUP-ARTWORK.md), the [visibility rules](VISIBILITY-RULES.md), the [platform checklist](TESTING-GUIDE.md) and the [completion report](PHASE-0-COMPLETION-REPORT.md).
