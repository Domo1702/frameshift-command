# Explorer game notifications — private preview 0.10.0-preview.3

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


This preview adds native Windows notifications above Elite Dangerous. Exploration remains in private testing on `codex/exploration-game-overlays`; production master and the public update feed are unchanged.

## Controls

Open **Settings → Explorer Game Notifications**, or **Explorer → notification settings**. Choose game, app, or both; enable/disable alerts; select small, medium, or large; and choose top/bottom left, centre, or right. Horizontal and vertical insets use display-scaled pixels. Automatic display follows the game's client area; a specific display can also be selected. **Test game notification** shows a marked test for three seconds, including when the game is not focused.

Each game notification lasts three seconds. Automatic notifications require Elite Dangerous to be visible and in the foreground. Use borderless or windowed mode; exclusive fullscreen is not covered. FrameShift can be minimised. Notifications are topmost, cannot take keyboard focus, and allow mouse clicks through to the game.

Event categories remain per Commander: route, destination, confirmed biological signals, genetic sampling, completed genetic analysis, Codex, and high-value bodies. Codex and high-value notices default off. Placement and delivery preferences are global to this preview installation and persist in its SQLite preferences.

## Discovery value estimates

Sampling and completed-analysis alerts show the identified organism's **estimated base payout**, using the same bundled, licensed species table as the Explorer page. For example, supported Stratum Tectonicas evidence displays `Est. base: 19,010,800 Cr`. Credits are earned after selling the data; the popup does not add to the Commander balance. First-discovery bonuses are excluded and are never inferred from first footfall or a biological signal count.

Confirmed biological signals without an identified species show **Estimated value: Unknown**. Unsupported species identifiers also remain Unknown. When enabled, high-value body alerts include the existing conservative scan/mapping estimate; incomplete or nav-beacon-only data cannot create a value. Mapping completion can update the body's estimate. These are estimates, not guaranteed sale proceeds. The three-second duration and placement controls are unchanged.

## Evidence and lifecycle

- The existing journal ingestion pipeline publishes notifications natively; a minimised main WebView is not responsible for timing or detecting events.
- Only fresh `LIVE_CONFIRMED` events qualify. Initial history, replay, profile changes, reconnect baselines, cached body data and routine status snapshots do not produce discoveries.
- Biological signal notices require biology in the triggering event. Genetic `Log`, `Sample`, and `Analyse` events have separate sampling/completion notices.
- Queue length is bounded to eight. Changing system/profile, entering replay, disconnecting, disabling delivery, or disabling a category clears affected pending notices.
- A transparent, non-activating WebView renders the alert. Native timing starts after the renderer acknowledges the notice. A stalled renderer times out rather than retaining an invisible alert indefinitely.
- Journal files are read only. Preview identity/data/WebView storage remain separate from production, and production update installation is disabled.

## Validation

- TypeScript validation and preview frontend build passed.
- 391 frontend unit tests, 70 backend tests, and 16 Explorer browser scenarios passed.
- Browser tests cover all four Explorer views from 1920×1080 down to 560×600, saved notification settings, and historical/replay/profile isolation.
- The prior overlay baseline (preview.2) passed native Windows acceptance using synthetic journals and a separate WinForms game target through a **preview-only** window-title override. It exercised the real watcher, SQLite preferences, IPC, renderer and OS window styles. It verified all six positions, all three sizes, client-area anchoring, three-second visibility, no focus change, click-through styles, minimised main-window delivery, category/master disable, persistence after restart, and unchanged journal bytes.
- That baseline recorded OS observations ranging from 2.946–2.965 seconds (polling latency included). See `explorer-overlay-native-verification.json`. This validates a synthetic game window; an actual Elite Dangerous session still needs user acceptance, including the user's display scaling and game display mode.

The preview.3 calculation, journal identifier and popup renderer checks passed. Exact values, Unknown cases and all three notification sizes are covered. Its native value test was interrupted by another application taking foreground focus, so no successful preview.3 live-value native acceptance is claimed; actual in-game acceptance remains pending. Browser screenshots are included with the local preview delivery.

To reproduce native acceptance, build with `scripts/build-explorer-preview.ps1`, copy `src-tauri/target/release/frameshift-command.exe` to `.tools/explorer-overlays/FrameShift-Explorer-Overlay-Preview.exe`, and run `node scripts/explorer-overlay-smoke.mjs`. Provide compatible `tauri-driver.exe` and `msedgedriver.exe` through `TAURI_DRIVER` and `EDGE_DRIVER` (or PATH). The harness creates isolated synthetic data, launches its own visible game target, and captures only that target's notification rectangle. It does not drive a running game or use personal journals. Close any prior harness instance before running it, and leave its synthetic game window focused. Set `EXPLORER_TEST_VALUE_ONLY=1` for the focused live discovery-value check.

## Installation and rollback

Use `FrameShift Command Explorer Preview_0.10.0-preview.3_x64-setup.exe`. Close the existing **Explorer Preview** before installing. This unsigned private installer updates the isolated Explorer Preview, not the production app. Keep a backup of the Explorer Preview data folder shown in its diagnostics before downgrading a preview. No automatic installation or production release is performed.

To stop the feature, disable Explorer notifications or close Explorer Preview. Production FrameShift continues using its own application identity and database. To return to an earlier preview, close preview.3, uninstall **Explorer Preview** only, install the retained earlier preview installer, and restore the preview data backup if necessary. Do not remove production data or game journal files.

## Reference audit

OD Explorer's public notification settings at revision `b9103a155043163405a0993a33147a4fd6a609f1` were inspected for placement, sizing and inset behavior. Implementation is independent; no OD Explorer source or assets are bundled. FrameShift additionally offers centred placements and automatic game-client anchoring.
