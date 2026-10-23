# Explorer game notifications — private preview 0.10.0-preview.2

This preview adds native Windows notifications above Elite Dangerous. Exploration remains in private testing on `codex/exploration-game-overlays`; production master and the public update feed are unchanged.

## Controls

Open **Settings → Explorer Game Notifications**, or **Explorer → notification settings**. Choose game, app, or both; enable/disable alerts; select small, medium, or large; and choose top/bottom left, centre, or right. Horizontal and vertical insets use display-scaled pixels. Automatic display follows the game's client area; a specific display can also be selected. **Test game notification** shows a marked test for three seconds, including when the game is not focused.

Each game notification lasts three seconds. Automatic notifications require Elite Dangerous to be visible and in the foreground. Use borderless or windowed mode; exclusive fullscreen is not covered. FrameShift can be minimised. Notifications are topmost, cannot take keyboard focus, and allow mouse clicks through to the game.

Event categories remain per Commander: route, destination, confirmed biological signals, genetic sampling, completed genetic analysis, Codex, and high-value bodies. Codex and high-value notices default off. Placement and delivery preferences are global to this preview installation and persist in its SQLite preferences.

## Evidence and lifecycle

- The existing journal ingestion pipeline publishes notifications natively; a minimised main WebView is not responsible for timing or detecting events.
- Only fresh `LIVE_CONFIRMED` events qualify. Initial history, replay, profile changes, reconnect baselines, cached body data and routine status snapshots do not produce discoveries.
- Biological signal notices require biology in the triggering event. Genetic `Log`, `Sample`, and `Analyse` events have separate sampling/completion notices.
- Queue length is bounded to eight. Changing system/profile, entering replay, disconnecting, disabling delivery, or disabling a category clears affected pending notices.
- A transparent, non-activating WebView renders the alert. Native timing starts after the renderer acknowledges the notice. A stalled renderer times out rather than retaining an invisible alert indefinitely.
- Journal files are read only. Preview identity/data/WebView storage remain separate from production, and production update installation is disabled.

## Validation

- TypeScript validation and preview frontend build passed.
- 390 frontend unit tests, 69 backend tests, and 14 Explorer browser tests passed.
- Browser tests cover all four Explorer views from 1920×1080 down to 560×600, saved notification settings, and historical/replay/profile isolation.
- Native Windows acceptance used synthetic journals and a separate WinForms game target through a **preview-only** window-title override. It exercised the real watcher, SQLite preferences, IPC, renderer and OS window styles. It verified all six positions, all three sizes, client-area anchoring, three-second visibility, no focus change, click-through styles, minimised main-window delivery, category/master disable, persistence after restart, and unchanged journal bytes.
- Recorded OS observations ranged from 2.946–2.965 seconds (polling latency included). See `explorer-overlay-native-verification.json`. This validates a synthetic game window; an actual Elite Dangerous session still needs user acceptance, including the user's display scaling and game display mode.

To reproduce native acceptance, build with `scripts/build-explorer-preview.ps1`, copy `src-tauri/target/release/frameshift-command.exe` to `.tools/explorer-overlays/FrameShift-Explorer-Overlay-Preview.exe`, and run `node scripts/explorer-overlay-smoke.mjs`. Provide compatible `tauri-driver.exe` and `msedgedriver.exe` through `TAURI_DRIVER` and `EDGE_DRIVER` (or PATH). The harness creates isolated synthetic data, launches its own visible game target, and captures only that target's notification rectangle. It does not drive a running game or use personal journals. Close any prior harness instance before running it.

## Installation and rollback

Use `FrameShift Command Explorer Preview_0.10.0-preview.2_x64-setup.exe`. Close the existing **Explorer Preview** before installing. This unsigned private installer updates the isolated Explorer Preview, not the production app. Keep a backup of the Explorer Preview data folder shown in its diagnostics before downgrading a preview. No automatic installation or production release is performed.

To stop the feature, disable Explorer notifications or close Explorer Preview. Production FrameShift continues using its own application identity and database. To return to preview.1, close preview.2, uninstall **Explorer Preview** only, install the retained preview.1 installer, and restore the preview data backup if necessary. Do not remove production data or game journal files.

## Reference audit

OD Explorer's public notification settings at revision `b9103a155043163405a0993a33147a4fd6a609f1` were inspected for placement, sizing and inset behavior. Implementation is independent; no OD Explorer source or assets are bundled. FrameShift additionally offers centred placements and automatic game-client anchoring.
