# FrameShift Command

**Development channels:** `master` is stable source; `preview` is the single combined Explorer/Exobiology + Powerplay test build. Approved installers are distributed through the public releases repository. See [Shared Preview guide](docs/PREVIEW.md). Current stable release: **v0.10.0**, including Explorer, Exobiology Intelligence, Powerplay and material collection notices together. See the [0.10.0 release report](docs/RELEASE-0.10.0.md). Older version-specific sections below describe their original releases.

A local-first Windows desktop companion for Elite Dangerous: Odyssey, built with Tauri 2, Rust, SQLite, React, and TypeScript. Journal events drive the orange/cyan dashboard. The installed application needs no Node.js, Python, or separate server.

Version **0.5.0** introduces the approved cinematic Commander/Ship, Current System and Station panels, with a compact AI assistant below. Arrival notices appear at the centre for three seconds, then remain below AI until the next system jump. Existing Materials, Surface Tracker, engineering, nearby searches, profile/replay isolation and signed updates remain available. See [release report](docs/RELEASE-0.5.0.md), [user guide](docs/USER-GUIDE.md) and [updates](docs/UPDATES.md).

## Install and connect

1. Download the installer from the [public 0.10.0 release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.0), or run the local build at `src-tauri/target/release/bundle/nsis/FrameShift Command_0.10.0_x64-setup.exe`. Updater-enabled builds can install it through Settings → Check for updates. Older builds through 0.1.24 require this manual installation once. Update signatures are configured; Windows Authenticode signing is not. Microsoft WebView2 is required; the installer can bootstrap it if absent, which needs internet access.
2. Open FrameShift Command. Connect the detected folder, or use **Settings → Browse → Import & watch**.
3. The default folder is `%USERPROFILE%\Saved Games\Frontier Developments\Elite Dangerous`. The first import reads existing journals; subsequent events update the dashboard automatically.
4. Select a commander in the top bar if multiple profiles are available. Live and Legacy identities are separated.

Game files are opened read-only. EDSM, Spansh and AI sharing start disabled. Enable **Spansh nearby searches** in Settings for automatic HGE candidates and Mining tab searches at your selected range (100 LY by default, up to 5,000 LY); other community searches remain within 100 LY. No API key is needed for local tracking, planning or these public galaxy searches. **Try simulated replay** uses separate, visibly labeled demo data; reconnect your journal folder to return to real records.

## Included

- Centred three-second arrival alerts across all pages, with no focus transfer or sound. Afterwards, the system notice history remains below AI until the next jump. Disable alerts in Settings; initial history and simulated replay stay quiet.
- Automatic release checks on startup and every six hours, with release notes, signed downloads, install-on-click and a persisted Settings toggle/manual check. No GitHub login is required.
- Historical import, live file notifications, append/rotation recovery, durable checkpoints, partial-line handling, transactional SQLite state, diagnostics and backups.
- Recorded materials, cargo/backpack/ship locker, ships/loadouts/stored modules, engineer progress, ranks/reputation and accepted missions. Missing historical records remain unknown.
- Readable fitted/stored/catalog component names, including armour, journal localization tokens, class/rating, weapon mounts and current ship aliases.
- Catalog search; 47 hulls/970 module records; compatible fitting, mass/power/cargo/fuel/cost/jump and basic unengineered defense, editable progression budgets, saved builds/comparison, FrameShift JSON and SLEF import/export. A bounded FSD/power-plant optimizer respects cost, cargo and power constraints.
- EDSM enrichment and opt-in Spansh nearby faction-state, trader, ring-hotspot and positive-demand market searches. Source dates, cache age and prediction uncertainty stay visible; local HGE timers retain original lifetimes.
- Materials grouped into Raw/Manufactured/Encoded cards, with Grade 1–5/type/search/favorites filters, stock bars and planned shortages. Material conversion planning lives in **Materials → Trade planner**. Engineer references/pin plans and accepted mission stop ordering retain explicit unknowns.
- Four-section console dashboard with 30 bundled space/station backgrounds and a generic illustrated Commander portrait. The new layout archives earlier layouts; saved preferences remain available. A resizable window, text-size preferences, compact mode and session always-on-top are retained.
- Portrait layouts with automatic navigation rail, saved text sizes and stronger contrast. 48 hull illustrations plus local, per-hull GLB/STL imports with interactive rotation and zoom.
- Engineer distance groups update on journal position changes using bundled public EDSM home-system coordinates. Matching ship photos for 48 hull types alternate with the current visual every 30 seconds and work offline.
- Optional on-demand Responses API with local/catalog/saved-draft/consented-cache tools and reviewed starter proposals. Windows Credential Manager stores the key. Paid execution remains untested.

## Development

Install Node.js 22.12+ (tested with 24), npm, Rust 1.90+ with MSVC, Visual Studio C++ Build Tools/Windows SDK and WebView2. See [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/). Release installers require the original updater signing key; see [building and publishing updates](docs/UPDATES.md). Development mode does not require signing a bundle.

```powershell
npm ci
. .\scripts\rust-env.ps1
npm run desktop:dev
```

`npm run dev` is a **simulated browser preview** without local journal/credential access.

```powershell
npm run check
npm test
npm run test:ui
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-rust.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-desktop.ps1
```

UI tests use installed Microsoft Edge. On a restricted filesystem, set `TEMP` and `TMP` to an existing writable project directory before Vitest. `scripts/rust-env.ps1` uses an installed Rust/MSVC environment or detects this workspace's existing local toolchain, with Cargo dependencies under ignored `.tools/cargo`.

`node scripts/native-smoke.mjs` tests the release EXE through Tauri's documented WebDriver protocol. Install `tauri-driver` and matching Microsoft Edge WebDriver; set `TAURI_DRIVER` and `EDGE_DRIVER` to their paths if the script's local defaults do not apply. It writes only synthetic journals and isolated app data under `.tools`.

`node scripts/arrival-alerts-smoke.mjs` checks the legacy Tactical Beacon, journal-only HGEs, mapped pristine ring requirements, focus, portrait/wide placement, settings/replay and a live public exact-system Spansh report, using the same isolated native setup.

`node scripts/engineer-distances-ships-smoke.mjs` checks both engineer lists, live distance reordering, all bundled ship photos, 30/60-second alternation, hull changes and portrait/wide layouts using isolated native data and no external runtime requests. `node scripts/sync-visual-references.mjs` is an explicit public-reference maintenance task, not an automatic runtime scrape.

`node scripts/dashboard-portrait-smoke.mjs` checks the packaged dashboard at full-HD and smaller portrait widths, plus a wide window, using isolated journals and live public Spansh reports. It verifies fitted HGE controls, readable headings, visible system metadata after a jump and full-width ship imagery.

`node scripts/dashboard-mining-smoke.mjs` verifies automatic searches for all 30 indexed hotspot commodities with live public Spansh, plus local mapped rings, range/refresh persistence, background jumps and portrait controls. It uses isolated synthetic data and never runs an installer.

`node scripts/app-updates-smoke.mjs` checks the real public feed and signed download using a preserved older executable, synthetic journals and isolated app data. It never invokes installation. Set `UPDATE_TEST_APP` and add `--current` to verify the current release is up to date.

`node scripts/materials-smoke.mjs` verifies journal-driven material cards, grade/type filters and read-only conversion planning in the release EXE, using the same prerequisites and isolated synthetic data.

`node scripts/stored-modules-smoke.mjs` verifies stored-module type filtering, readable transfer estimates and live snapshot updates with isolated native data.

`node scripts/dashboard-materials-smoke.mjs` checks dashboard replenishment reminders, live balance updates, material-type switching and saved target settings in the native app.

`CONSOLE_TEST_STABLE=1` with `node scripts/console-dashboard-smoke.mjs` verifies the production console at nine native window sizes using isolated synthetic journals, including panel data, ship/profile changes, station transitions, centred alerts, retained history, restart and replay. See [console documentation](docs/DASHBOARD-CONSOLE.md).

## Local data and recovery

**Settings → Read diagnostics** shows the actual database path, event count and recent parse warnings. The normal path is the Tauri application-data directory for `com.frameshift.command`; `FRAMESHIFT_DATA_DIR` overrides it for isolated tests.

Use **Export SQLite backup** before replacing data. Choose a new filename; existing backups are not overwritten. Backups contain private journal records, but no API keys.

For corruption recovery, close the app, preserve the complete application-data folder including WAL/SHM files, move the unhealthy database and sidecars aside, then reopen and reimport. Alternatively restore a known good exported backup as `frameshift.sqlite` while the app is closed. Retain the old files until recovery is verified. Reimport restores journal state; builds/cache/backend preferences need a backup. Dashboard layouts are stored separately in local WebView storage. Never edit game journals to repair the app.

## Documentation

- [User guide](docs/USER-GUIDE.md)
- [API and privacy configuration](docs/API-CONFIGURATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Feature checklist](docs/PROGRESS.md)
- [Known limitations](docs/KNOWN-LIMITATIONS.md)
- [Verification evidence](docs/VERIFICATION.md)
- [Data provenance and attribution](docs/DATA-SOURCES.md)

Elite Dangerous and associated game data belong to Frontier Developments. This is an independent companion app. Original data terms are retained in [CORIOLIS-LICENSE.md](data/CORIOLIS-LICENSE.md).
