# Tactical HUD Phase 8 internal candidate guide

The internal candidate uses the combined FrameShift Preview app and its existing data identity on private `2.0.0`. Keep the stable installation and its data for normal use. Tactical HUD and Elite Intel remain opt-in for new profiles. Existing layout, activity and speech preferences are retained.

## Set up and check the overlay

1. In **Settings → Journal Connection**, select the game's journal folder. Confirm that FrameShift sees the current session.
2. Use **Settings → Tactical HUD → Overview**. Enable the HUD and select **Launch prototype test mode**. The four preview scenes use demonstration data.
3. Use **Layout editor** to position each panel and adjust scale, opacity and angle. The Mining prospector advisory has independent controls. Use the actual display aspect ratio. Keep instruments, reticles and subtitles clear.
4. Choose Automatic or a manual mode. **Adaptive HUD** controls temporary defensive assistance, hysteresis and activity profiles. **Notifications** controls priority, visual delivery, optional speech, history and retention.
5. In **Visibility**, check the emergency shortcut shown in the app. Test **Emergency hide** and **Resume when eligible**. A game or renderer reconnect leaves an emergency hold in place until explicit resume. Closing and relaunching FrameShift starts a new emergency state.
6. Use **Overview → Start** for live use. Desktop composition expects a borderless or windowed game. Leave VR and Elite Intel off unless you use them.

| Area | Where to start | Evidence limits |
| --- | --- | --- |
| Mining | Open Mining Intelligence and set your profile. Confirm prospecting, refinement, cargo and the actual sale individually. | Prices and targets are labelled estimates. Collected and refined quantities remain separate from sold quantities. |
| Exobiology | Open Exobiology Intelligence. Select the live Commander and body. Review sample progress and the expedition ledger. | Position-based guidance requires a matching body and recent position. Discovery bonuses and payouts count only from the associated evidence. |
| Combat | Open Combat Intelligence for target scan, ship status, missions and reward ledger. | Data appears at the reported scan stage. Pending credits and solo mission estimates have separate labels. |
| Adaptive HUD | Use Automatic to test transitions among travel, mining, biology and combat. Use a manual lock to hold an activity view. | Stale or ambiguous activity evidence can keep the current layout or enter a fallback. |
| Elite Intel | Start the matching Elite Intel adapter and open **Settings → Integrations → Elite Intel**. Test registration and optional speech separately. | The supported wire actions are the existing page control and announcements. New HUD commands and query actions use the FrameShift local console. |
| SteamVR | Open **Virtual reality**, use the offline layout preview, then calibrate with an active session. Use **Desktop only** for desktop testing. | Physical headset acceptance is required for compatibility, comfort and real compositor performance. |

[Telemetry capabilities](TELEMETRY-CAPABILITY-MATRIX.md) · [Mining](PHASE-2-IMPLEMENTATION.md) · [Exobiology](PHASE-3-IMPLEMENTATION.md) · [Combat](PHASE-4-IMPLEMENTATION.md) · [Adaptive HUD](PHASE-5-IMPLEMENTATION.md) · [Elite Intel](../ELITE-INTEL.md) · [SteamVR setup and acceptance](PHASE-7-IMPLEMENTATION.md)

## Diagnose a problem

Use **Tactical HUD → Diagnostics** for telemetry freshness, renderer status, visibility reason and transport samples. **Virtual reality** shows SteamVR availability, dashboard, scene matching and seated calibration. **Integrations → Elite Intel** shows registration and speech status.

| Symptom | Check |
| --- | --- |
| Game window unavailable | Use borderless or windowed mode and focus Elite Dangerous. Confirm the selected on-screen display from the layout preview. |
| Waiting for matching game session or essential state | Check Journal Connection and enter a supported game context. The renderer waits for matching session and window data. |
| Windows renderer unavailable | Verify the installer contains the native helper. Restart the HUD once and check Diagnostics. |
| Linux renderer unavailable | Verify the packaged X11 libraries and an active X11 or qualifying XWayland display. Native Wayland without XWayland is unsupported. |
| SteamVR panels are hidden | Open the VR status panel. Check headset tracking, dashboard, exact Elite Dangerous scene and desktop suppression. An unconfirmed scene or unsupported on-foot context hides the panels. |
| Elite Intel is unregistered | Check that the compatible adapter is running, the address is loopback, and the registration response arrived. Normal HUD use works with the integration disabled. |
| Overlay appears in an unreported menu | Use the configured emergency shortcut. Include the menu, window mode and renderer in the issue. [Visibility rules](VISIBILITY-RULES.md) |

Select **Review support report** to view the JSON locally. The report includes application and IPC versions, platform and display classification, renderer and VR state, telemetry counters, recent event types, activity classifications, and sampled transport metrics. It excludes paths, credentials, command arguments, identities, exact event times, payloads, chat and audio. The live Settings view can show private journal locations. The report is view-only. Use Settings → Data & Updates → Support & Diagnostics for an encrypted Flight Recorder export with a limited HUD summary.

In 2.0.1, **Refresh diagnostics** updates the schema-3 report, including saved and requested settings,
accepted presentation, validation, synchronization times, application language and sanitized errors
from preferences, artwork, presentation and renderer startup/IPC. The added timestamps describe HUD
delivery and failure events.

## Install, upgrade and recover

- Verify the SHA-256 from the private candidate record. Run the x64 NSIS EXE on Windows. Use native package tools for the x86-64 DEB and RPM, or make the AppImage executable and launch it. Linux display and system dependencies vary by distribution. Follow the [platform test guide](TESTING-GUIDE.md).
- Close FrameShift Preview. Use the existing database backup option or make an offline copy of the complete Preview data directory before replacing a version. Record the previous installer and hash. Windows Preview data is under `%APPDATA%\com.frameshift.command.preview` by default. Keep the stable and Preview databases separate.
- To roll back, close the candidate, reinstall the previous verified Preview, and restore the matching pre-upgrade data copy before reopening it. Preserve the post-upgrade backup if it contains new observations. Phase 8 has no new schema migration. The SQLite runtime still changed, so test recovery with the actual retained data.
- Preview's public updater is disabled. Code signing and installer trust are evaluated separately from checksum verification. Start with a copied profile for internal testing.

## Controlled beta and issue triage

Test Windows and Linux X11 separately, with actual supported window modes. Include a standard display and an ultrawide. Have activity testers perform a complete mining trip and sale, a biological expedition with incomplete and accepted samples, and a combat session with rewards and redemption. Exercise transitions, menus, focus loss, restart and emergency hide throughout. Voice and headset testers use mutually compatible adapters and report their versions. Use the Phase 7 headset procedure and capture equivalent measurements with and without the overlay.

Log each issue in the private repository with build, OS, display session, game mode, activity, backend and reproducible steps. Include frequency, expected behavior, observed behavior, impact and any relevant headset or adapter version. Attach only reviewed diagnostic information. Treat data loss, incorrect accounting, unrecoverable crash, authorization failure and a failed mandatory hide as P0. Record owner, affected packages and the regression check before closing a release blocker.

Use P1 for substantial loss of a supported workflow or repeated recovery failures, P2 for bounded usability and compatibility defects, and P3 for low-impact polish. Assign ownership to the module or platform that can verify the fix. Record the platform and exact package for each reproduced issue.

## Repeat the controlled checks

- Build the exact candidate revision with `npm run desktop:preview` on Windows or `npm run desktop:preview:linux -- --all-bundles` on Linux. Both use the combined Preview configuration. Keep each release under its own version and source receipt.
- Run `npm test`, `npm run test:ui`, Rust tests with the `preview` feature, and CTest in the platform helper build directory. Use `scripts/test-tactical-hud-native.mjs` for managed IPC under an available desktop display. Set `FRAMESHIFT_HUD_SOAK_SECONDS` to `1800` for a 30-minute frame and visibility soak.
- Pass the extracted Windows executable to `scripts/test-tactical-hud-app.mjs` with `--journal-fixture --adaptive-fixture --vr-fixture --elite-intel-fixture --readiness-fixture`. These fixtures use an isolated profile, synthetic journals and a local test socket.
- Pass the previous Preview and candidate executables to `scripts/test-tactical-hud-upgrade.mjs`. It opens both versions against a temporary Preview identity and compares backups, checkpoints, preferences and the unchanged synthetic journal.
- Inspect the software inventory, licence archive, checksum file and build manifest before handing packages to a tester. Retain the package and matching database backup together for rollback.
