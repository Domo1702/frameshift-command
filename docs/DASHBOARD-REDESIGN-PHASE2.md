# Phase 2 — responsive dashboard and private Windows preview

Preview: **0.3.0-preview.1**, Windows x64, 2026-10-14.

[Private feature branch](https://github.com/Domo1702/frameshift-command/tree/feature/dashboard-redesign-preview) · [Private preview downloads](https://github.com/Domo1702/frameshift-command/releases/tag/v0.3.0-preview.1)

This continues the approved Phase 1 dashboard and its 48 cinematic ship backgrounds. Production remains 0.2.7. The production branch, public release repository and update feed were not changed. Public delivery requires the user's subsequent testing and explicit approval.

## Commits

| Work | Commit |
| --- | --- |
| Phase 1 dashboard layout | [3c83b13](https://github.com/Domo1702/frameshift-command/commit/3c83b13) |
| Phase 1 artwork integration and verified fallbacks | [57886d5](https://github.com/Domo1702/frameshift-command/commit/57886d5) |
| Phase 2 responsive cards and focused browser checks | [cf95df3](https://github.com/Domo1702/frameshift-command/commit/cf95df35e0fa2bee7a29bf3810873a2723cf9312) |
| Preview isolation, packaging and native QA tools | [802d77d](https://github.com/Domo1702/frameshift-command/commit/802d77d6a2b00d84f723ff5829e7ef50bed710cc) |
| Readable journal reserve labels and stronger native navigation checks | [b5a810d](https://github.com/Domo1702/frameshift-command/commit/b5a810da503ede4167041950a6880af9c0ca8ed9) |

The installer contains the application code at `b5a810d`; the following evidence commit adds documentation and captures without changing application code.

## Layout and functional changes

Short windows use a compact Commander banner with readable telemetry in normal document flow. Long names and larger text can grow the banner without covering the system line. Current System remains a separate card with visible facts, a station illustration, known services and System Copy.

HGE and Mining share a row in suitable short or wide windows. Each card adapts to its own available width using container queries. Narrower cards use wrapped rows, retaining material/commodity, destination, distance, evidence and Copy. The scrollable lists have keyboard focus indicators. Existing range options, refresh guards, consent handling, empty/loading/error states and View All navigation remain functional. Explicit custom Wide and Tall choices remain respected.

Materials category buttons wrap when their card is narrow. Journal reserve tokens such as `PristineResources` display as `Pristine`; absent reserves remain Unknown. This changes labels only. Predictions, mapped observations, community reports, journal data and ship calculations retain their existing meanings. No Track controls, drop probabilities or guaranteed material claims were introduced.

Existing navigation automatically becomes a rail at smaller widths while respecting the user's manual choice. Profile selection, layout migrations, stock preferences, journal watching and replay remain intact.

## Main files

| Area | Files |
| --- | --- |
| Dashboard layout | `src/dashboard.css`, `src/components/NearbyMiningSpots.tsx` |
| Preview version and update UI | `src/lib/build-info.ts`, `src/lib/updates.ts`, `src/App.tsx`, `src/components/AppUpdates.tsx`, `vite.config.ts` |
| Native isolation and packaging | `src-tauri/tauri.preview.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/src/desktop.rs`, `src-tauri/src/ai.rs`, `scripts/build-preview.ps1`, `package.json`, `.gitignore` |
| Verification | `tests/ui/dashboard-responsive.spec.ts`, `tests/ui/command-dashboard.spec.ts`, `tests/dashboard-fixture.mjs`, `src/components/PreviewUpdates.test.tsx`, `src/components/NearbyMiningSpots.test.tsx`, `scripts/dashboard-phase2-smoke.mjs`, `scripts/preview-window.ps1` |

## Preview isolation

| Setting | Preview behavior |
| --- | --- |
| Product and installer | FrameShift Command Preview |
| Application identifier | `com.frameshift.command.preview` |
| Default SQLite directory | `%APPDATA%\com.frameshift.command.preview` |
| Default WebView/local storage directory | `%LOCALAPPDATA%\com.frameshift.command.preview` |
| Windows credential service | `com.frameshift.command.preview` / OpenAI |
| Updater | No registered native updater plugin, no updater permissions, no production endpoint in preview configuration, no updater artifacts, and disabled frontend checks/installation |
| Journal handling | Existing read-only reader; the preview can read the same game journals as production |
| Test directory override | `FRAMESHIFT_PREVIEW_DATA_DIR`; production's `FRAMESHIFT_DATA_DIR` is ignored |

Startup refuses a preview binary configured with the production application identifier. Native diagnostics verified the preview defaults and actual isolated test database path; the test also supplied a production override sentinel and verified that no database was written there. WebView storage was explicitly isolated in the test and retained across its restart. Installer generation uses a separate install/uninstall product name.

The production package/Cargo version and `tauri.conf.json` stay at 0.2.7. Preview configuration supplies the distinct runtime and installer version. [Tauri configuration](https://v2.tauri.app/reference/config/) and [Windows installer documentation](https://v2.tauri.app/distribute/windows-installer/) describe the underlying configuration mechanisms.

## Validation results

- TypeScript validation: passed.
- Frontend tests: **124 passed, 32 files**.
- Rust journal/database/provider regressions with `--features preview`: **36 passed**.
- Relevant Edge browser flows: **15 passed**.
- Normal frontend build and preview frontend/native NSIS build: passed.
- Packaged native preview: all eight window sizes and functional checks passed.

Native verification uses the packaged executable, real IPC, SQLite cache access, journal ingestion, Windows clipboard and a real shutdown/restart. All journals and external reports are synthetic QA fixtures. The cache is seeded in the isolated test database and provider throttling prevents outgoing searches; no game journals, credentials or production database are included in the evidence. The clipboard's previous contents are restored by the test.

Checked: no overlapping widgets, covered banner text, clipped controls or unintended horizontal scrolling; readable destination text; independent HGE/Mining radii; commodity filtering; refresh and navigation; Commander and hull switching; credit increases/decreases; engineered DPS/shield capacity; fuel/cargo-dependent range; replay isolation; unchanged journal hashes after reads; and saved layout/radii/profile persistence after native restart. Browser/unit checks additionally cover large text, long names, unknown data, loading/errors, station evidence, all 48 artwork files, fallback behavior and existing layout migrations.

Commands:

```powershell
npm run check
npm test
npm run build
. ./scripts/rust-env.ps1
cargo test --manifest-path src-tauri/Cargo.toml --features preview
npx playwright test tests/ui/command-dashboard.spec.ts tests/ui/dashboard-redesign.spec.ts tests/ui/dashboard-responsive.spec.ts tests/ui/dashboard-mining.spec.ts tests/ui/dashboard-materials.spec.ts tests/ui/display.spec.ts tests/ui/engineers.spec.ts
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-preview.ps1
node scripts/dashboard-phase2-smoke.mjs
```

## Actual native window screenshots

Windows outer frame dimensions were measured and resized through Win32 rather than treating Edge's WebView rectangle as the full application window. The captures include the native title bar. At the tested 100% display scale, the native frame uses 16 horizontal and 39 vertical pixels.

| Outer application window | Actual client viewport | Screenshot |
| --- | --- | --- |
| 1920 × 1080 | 1904 × 1041 | [Landscape](screenshots/phase2-native-1920x1080-window.png) |
| 1600 × 900 | 1584 × 861 | [Landscape](screenshots/phase2-native-1600x900-window.png) |
| 1366 × 768 | 1350 × 729 | [Compact landscape](screenshots/phase2-native-1366x768-window.png) |
| 1080 × 1920 | 1064 × 1881 | [Full portrait](screenshots/phase2-native-1080x1920-window.png) |
| **1080 × 960** | **1064 × 921** | [Primary half-screen layout](screenshots/phase2-native-1080x960-window.png) |
| 900 × 900 | 884 × 861 | [Square](screenshots/phase2-native-900x900-window.png) |
| 760 × 1000 | 744 × 961 | [Narrow](screenshots/phase2-native-760x1000-window.png) |
| 576 × 639 | 560 × 600 | [Existing supported client minimum](screenshots/phase2-native-576x639-window.png) |

[Machine-readable native evidence](screenshots/phase2-native-verification.json) also records DPR, measured text sizes, geometry checks and startup dimensions. Browser captures at the requested client dimensions are saved alongside these as `phase2-browser-*.png`. Small windows require vertical scrolling; full portrait uses natural card heights rather than stretching content.

![Native preview at 1080 × 960; synthetic QA data](screenshots/phase2-native-1080x960-window.png)

## Private delivery and installation

Download from the [private source repository's preview prerelease](https://github.com/Domo1702/frameshift-command/releases/tag/v0.3.0-preview.1), while signed in with repository access. This is a private delivery equivalent to a private Actions artifact. No release is published in `Domo1702/frameshift-command-releases`.

Installer: `FrameShift Command Preview_0.3.0-preview.1_x64-setup.exe`, **43,859,123 bytes** (about 41.83 MiB).

SHA-256:

```text
fd49d1e687a1c0e56b84905ad2590a0791b31442afbbbf612d833ba038776f39
```

1. Leave production installed. Run the Preview installer and accept its separate Preview installation directory.
2. Launch **FrameShift Command Preview**. Its native title and Preview badge distinguish it from production.
3. Select your Elite Dangerous journal directory in Settings. The preview rebuilds its own history without changing those files. Re-enable desired provider consent in the preview; production preferences are not copied.
4. Position its window in the top half of the portrait screen and test normal gameplay, resizing, scrolling, ship changes, copying and searches.

WebView2 is required; the installer can bootstrap it if absent. This build has no Authenticode signature and no production updater signature/artifacts. Windows may show an unsigned-app prompt. The QA screenshot ZIP and checksum/readme assets accompany the installer in the private prerelease.

## Safe rollback

Close Preview and return to the existing production app. To remove it, uninstall **FrameShift Command Preview** through Windows Apps. Production's application, database, layouts and WebView data are separate and require no restoration. If you choose to clear preview data, remove only the two `com.frameshift.command.preview` directories listed above after closing Preview. Keep the game journal directory.

## Known limitations and release gate

- Native geometry was tested at 100% Windows display scale. Other DPI settings and the physical portrait-monitor arrangement still need user testing.
- The packaged executable was exercised; the NSIS installer was generated and its identity reviewed, but installation/uninstallation was not executed during QA.
- Native WebDriver reported that the installed Edge version is newer than its tested version; all requested native operations passed.
- Live gameplay and live external provider availability require user testing. QA deliberately uses synthetic journals and reports; frontend and Rust tests preserve provider/evidence rules.
- Unknown ship calculations and unrecorded station services stay explicit. Mining commodity display selection retains its existing per-mounted-widget behavior; radii, layouts and stock preferences persist.
- AI ship artwork retains the documented fine-detail/paint-job limitations. Station imagery is decorative artwork. Existing Vite large-chunk warnings remain; broader bundle splitting is outside this phase.

**STOP: this preview is ready for private testing. No public release, production feed update or master merge is authorized until the user tests and explicitly approves it.**
