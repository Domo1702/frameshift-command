# FrameShift Command

FrameShift Command is a local-first Windows and Linux desktop companion for **Elite Dangerous: Odyssey**, built with Tauri, Rust, SQLite, React and TypeScript. Read-only journal updates drive the orange/cyan dashboard, fleet tools, engineering planners, exploration intelligence and Powerplay workspace.

The **FrameShift 2.0 Preview** adds runtime language selection, localized game terminology and search, translated desktop overlays and notifications, and multilingual Supertonic 3 announcements. Mining, exploration, exobiology, combat, engineering, trade, navigation and Powerplay continue to use canonical game records. The optional Elite Intel connection opens pages and answers route, ship build, engineering, engineer, Powerplay target, HGE and Tactical HUD tools; while it is connected, Elite Intel voices FrameShift's announcements by default. [Preview setup](docs/PREVIEW.md) · [Elite Intel integration](docs/ELITE-INTEL.md)

## FrameShift 2.0 Preview installers

Private builds from branch `2.0.0`. The current installers report version `2.0.0-rc.1`. GitHub retains the workflow downloads for three days.

| Platform | Package | Download and setup |
| --- | --- | --- |
| Windows x64 | NSIS setup | [Private Windows artifact](https://github.com/Domo1702/frameshift-command/actions/runs/48022623754/artifacts/16151613592) · [Windows setup](docs/INSTALL-WINDOWS.md) |
| Linux x86-64 | DEB, RPM and AppImage | [Private Linux artifacts](https://github.com/Domo1702/frameshift-command/actions/runs/48068148994/artifacts/16173415941) · [Linux setup](docs/INSTALL-LINUX.md) |

On the build PC, the verified copies are in `.tools/preview/delivery/Localization-L8/` as `FrameShift-2.0-Preview-windows-x64.exe` and `FrameShift-2.0-Preview-linux-x86_64.zip`. [SHA-256 and build receipts](docs/localization/LOCALIZATION_ARTIFACT_MANIFEST.md) · [Private build workflows](docs/PREVIEW.md#build-and-validation) · [Earlier Preview installers](docs/PREVIEW.md#historical-preview-downloads)

**Stable v1.0.1** is available through the public release channel. [Stable Windows download](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v1.0.1)

## Languages

| Language | Native name | Interface | Overlays | Notifications | Supertonic |
| --- | --- | --- | --- | --- | --- |
| English | English | Master pack | Windows tested | Windows and browser tested | English, Windows playback tested |
| German | Deutsch | Translated, review pending | Windows tested | Browser fixtures | German, Windows playback tested |
| French | Français | Translated, review pending | Windows tested | Browser fixtures | French, Windows playback tested |
| Spanish | Español | Translated, review pending | Windows tested | Browser fixtures | Spanish, Windows playback tested |
| Russian | Русский | Translated, review pending | Windows tested | Browser fixtures | Russian, Windows playback tested |
| Brazilian Portuguese | Português (Brasil) | Translated, review pending | Windows tested | Browser fixtures | Portuguese, Windows playback tested |

Open **Settings → Language & Voice** to select a language or resolve the application language from the game journal or operating system. Speech can use a separate language or follow the application. Catalogue switching works offline. Provision the verified Supertonic runtime, model and voice styles once to use local speech offline. The model uses shared English and Portuguese language codes. The five translations are available in every build without native-speaker review; please report wording problems so they can be fixed. UK and Brazilian accent review is pending. [Language settings](docs/localization/LOCALIZATION_LANGUAGE_SETTINGS.md) · [Platform evidence](docs/localization/LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md)

For the x64 Preview, use the NSIS setup on Windows with WebView2, or the DEB, RPM or AppImage package supplied for your Linux environment with WebKitGTK 4.1. Linux release acceptance, physical in-game overlays, and some installer lifecycle scenarios are still open. [Windows installation](docs/INSTALL-WINDOWS.md) · [Linux installation](docs/INSTALL-LINUX.md) · [Troubleshooting](docs/localization/LOCALIZATION_TROUBLESHOOTING.md)

## Workspaces

| Workspace | Features |
| --- | --- |
| Dashboard | Commander/Ship, Current System and Station panels; contextual assistant; separate Mining/HGE/Exobiology panels; one current-system Exobiology possibility notice; mining notices grouped by body; live material storage feedback; compact sample collection cards with base/conditional bonus totals. |
| Materials & Engineering | Compact 88-pixel Raw, Manufactured and Encoded cards with grades above icons and clear stock counts; separate Guardian/Thargoid rows; grade/search filters; watchlists, build shortages, trade planning, surface navigation, engineer progression and unlock planning. |
| Missions | Consistent mission/status rows, compact filters, responsive cards, journal-record details and an optional destination planner. |
| Ships & Builds | Recorded fleet/loadouts, stored module filters, fitting and engineering drafts, saved builds/comparison, FrameShift JSON/SLEF exchange, bundled artwork and optional local 3D models. Includes Anaconda Mk II support. |
| System Search & HGE Finder | Journal and consented community intelligence, stations/services, a polished responsive Outfitting console, nearby faction-condition candidates, evidence labels, distances and system Copy controls. Predictions do not guarantee signals or drops. |
| Navigation | Simple Spansh Neutron/Fleet Carrier JSON and English CSV import, saved-route library, journal-driven progress, copy-next, pause/resume and an optional independent HUD. Automatic route calculation remains unavailable. |
| Live Mining, Mining & Commodities | Live prospector composition/content/core/remaining snapshots, recorded ship telemetry and loadout, refinement/pickup events, sessions/reset and optional dated-price estimates; existing reported hotspots and prospecting candidates, planetary resource searches, cargo-aware market handoffs, Buy/Sell searches with All / Rare / Standard filters and 142 rare goods, route planning and market alerts. Source age and coverage remain visible. |
| Combat Operations | Live Combat, Targets, Bounties and History; stage-gated target snapshots, own shield state and last-reported hull, expiring warnings, configured weapons, bounded sessions, independent awards/redemptions and optional alerts. |
| Explorer & Exobiology | Balanced overview with aligned Current System text, grouped collapsible Findings, route import/export and a visible Known / New / Unknown discovery column. Silver-grey and soft copper-red destination names show EDSM community coverage in Overview and Active Route. Planet targets and arrival-star journal evidence remain distinct; Copy and horizontal route numbers are preserved. Includes unsold estimates, sampling, surface trackers and history. |
| Exobiology Intelligence | Audited conditions for 91 Odyssey species, with 89 yielding positive results in the bounded OD API comparison. Shared display/notification matching requires known audited conditions before automatic species naming. Includes DSS narrowing, species-inferred labels, regional/star/material conditions, observed genus evidence and optional Canonn reports. |
| Fleet Carrier | Owned-carrier artwork/identity/location, recorded tritium and capacity, service status, jump history and an independent desktop countdown overlay with saved position, scale, opacity, lock and click-through recovery. |
| Powerplay | Journal pledge, rank, merits and activity; local observations; targets/notes and bounded strategy; optional consented EliteHub Vault Intelligence with explicit evidence/coverage. |

Commander switching, separate Live/Legacy profiles, historical imports, isolated simulated replay, persistent preferences and signed automatic updates are retained. Responsive layouts support landscape windows and the primary **1080 × 960** half-screen portrait arrangement.

## Install and connect

Close FrameShift before installing the package for your platform. Launch **FrameShift Command Preview**, select your Commander, and connect your journal under **Settings → Journal Connection**. Use **Settings → Language & Voice** to choose languages and open **Voice library** for offline speech assets. The installed app runs without a separate server or developer tools. [Windows instructions](docs/INSTALL-WINDOWS.md) · [Linux instructions](docs/INSTALL-LINUX.md)

## Evidence, notifications and privacy

- Discovery cards use the approved Option 01 design: bold white headings, large outline icons and lighter predicted/deeper confirmed accents. Exobiology is green, Mining yellow and HGE orange. Scan cards show a clear heading, body, supported species and evidence badge; detailed technical/source information stays in Explorer. Unknown species remain explicit. Duration choices are 3, 5 and 10 seconds.

- Game journals remain read-only. Local tracking and planning need no API key.
- EDSM, Spansh, Canonn and on-demand AI lookups require their respective consent. Canonn biology reports are off by default and send only the system name/address, not Commander names or journals. Responses use a six-hour cache with rate-limit and offline handling.
- Exobiology uses one independently represented condition table audited against 10,609 calls to the installed OD Explorer API (9,908 unique synthetic cases). Missing required composition, nebula distance, region, star or material context withholds automatic species names. Observed genera and actual identifications remain visible. Limaxus and Radicoida automatic inference is withheld for documented API anomalies; personal observations and 60 legacy Codex entries remain available. Nebula-distance, raster boundaries and complete colour-variant presentation retain documented limits. See the [audit](docs/exobiology-od-audit.md) and [required-condition policy](docs/exobiology-required-context.md). Community reports remain separate from personal journal identification.
- Explorer route checks send destination system names to EDSM in background batches when the existing provider consent is enabled. Grey means a matching community record; warm red means no returned record. Missing records do not prove an untouched system, and known records do not establish complete exploration. Pending/errors remain neutral; replay blocks lookups. Reports expire after six hours.
- Cartographic figures remain base estimates and exclude first-discovery bonuses.
- Exobiology estimates distinguish base values from a conditional first-logged bonus scenario. First footfall and bonus eligibility remain unverified; journal sales are confirmed earnings.
- Sample collection cards show the organism/variant, recorded 1/3–3/3 progress, base estimate and conditional first-logged total (5× base). A separate switch and sample test are in Notifications. Fresh samples bypass older popups while their history is retained; partial sequences and unknown values remain explicit.
- Unified discovery notices offer app/game/Both/off delivery and 3/5/10-second durations. App-only is the default. Exobiology is green; routine Powerplay merit, route-update and destination-arrival messages are silent. Dashboard notices belong only to the current system visit; mining resources share one card per parent body. Game overlay remains experimental: automatic triggering with Elite Dangerous actually in the foreground still needs live-game acceptance.
- Powerplay retains personal journal activity and local observations, with optional separately consented EliteHub Vault Intelligence reports. Coverage, null controllers, evidence sources and data age remain explicit; full cascade forecasts and unavailable vulnerability metrics are not invented.
- AI Search is optional and on demand, requires your API key and separate sharing consent, and can incur provider charges. Windows Credential Manager stores the key. Paid live execution remains unverified.
- Software checks use the public GitHub update feed without sending Commander records or journals. Installation requires **Update now**; automatic checks can be disabled separately.

See [Exobiology sources and limits](docs/exobiology-intelligence.md), [Powerplay sources](docs/powerplay-sources.md), [provider/privacy configuration](docs/API-CONFIGURATION.md) and [update signing](docs/UPDATES.md).

## Source and release channels

| Channel | Purpose |
| --- | --- |
| `master` | Approved stable private source, currently v1.0.1. |
| `2.0.0` | Private development source branch. |
| `preview` | Shared Preview channel with an isolated application and profile. |
| [Public releases repository](https://github.com/Domo1702/frameshift-command-releases) | Stable installers, detached updater signatures and `latest.json`; no application source. |

New development goes to `2.0.0`. Production promotion requires explicit user release approval. Build the combined test application on Windows with `npm run desktop:preview`. Preview uses the `com.frameshift.command.preview` identity, separate data and WebView storage, and disables production update installation. [Shared Preview guide](docs/PREVIEW.md)

## Voice announcements

Supertonic 3 provides FrameShift’s opt-in offline voice announcements on Windows and Linux. The voice library preserves per-category settings, editable samples, CPU generation, bounded audio caching and Windows output routing. The verified model and runtime can be installed on request or imported offline. The Preview includes six Supertonic speech locales. See the [localization platform matrix](docs/localization/LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) for tested environments. [Setup and limits](docs/local-ai-voices.md)

Translators can work from a catalogue-only packet and provide screenshots or recordings made with synthetic data. [Translator guide](docs/localization/LOCALIZATION_TRANSLATOR_GUIDE.md) · [Localization documentation and attribution](docs/localization/LOCALIZATION_DOCUMENTATION_INDEX.md) · [Changelog](CHANGELOG.md)

Current System Discoveries has [saved vertical resizing](docs/discovery-resize.md). The [Fleet Carrier companion](docs/carrier-companion.md) adds an owned-carrier overview, last-recorded services and a separate movable desktop jump countdown. Its clock continues while FrameShift runs without new journal updates, but expiry awaits actual confirmation.

## Development

Requirements: Node.js 22.12+ (validated with Node 24), npm, Rust 1.90+ with MSVC, Visual Studio C++ Build Tools/Windows SDK, CMake 3.18+ and Microsoft WebView2.

```powershell
npm ci
. .\scripts\rust-env.ps1
npm run desktop:dev
```

`npm run desktop:dev` first builds the native Tactical HUD renderer (`npm run build:hud`, CMake; on Linux it needs the X11 and OpenGL development libraries); later runs rebuild only what changed under `native/tactical-hud/`. `npm run dev` runs a simulated browser version without native journal or credential access.

```powershell
npm run format:check
npm run lint
npm run types   # regenerate src/lib/generated from the Rust types (ts-rs)
npm run check
npm test -- --maxWorkers=2
npm run test:ui -- --workers=2
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-rust.ps1
npm run desktop:preview
```

Build a signed stable installer with `scripts/build-desktop.ps1`. Publishing requires the original updater signing key; never replace it for existing clients or commit signing material. See [building and publishing updates](docs/UPDATES.md).

Browser tests use Microsoft Edge on Windows and Playwright's bundled Chromium elsewhere, including CI (`npx playwright install chromium` once). Native smoke scripts use Tauri WebDriver and a matching Edge WebDriver, writing synthetic journals and isolated databases under ignored `.tools/` directories. Set `TAURI_DRIVER` and `EDGE_DRIVER` when needed. The update smoke checks/downloads signed artifacts without executing installation. Which smoke script to run when: [native smoke scripts](docs/SMOKE-TESTS.md).

## Preview validation

The Windows package passed extraction, the 36 language combinations and six-language playback checks. The Ubuntu runner verified package contents for DEB, RPM and AppImage and launched the installed DEB under Xvfb. Interactive installer lifecycle, Linux audio, in-game overlays and native-speaker review remain open. [Phase L8 report](docs/localization/LOCALIZATION_PHASE_L8_REPORT.md) · [Release readiness](docs/localization/LOCALIZATION_RELEASE_READINESS.md)

## Local data and recovery

**Settings → Data & Updates → Database & Diagnostics → Read diagnostics** shows the database path. Production uses the application-data directory for `com.frameshift.command`; `FRAMESHIFT_DATA_DIR` overrides it for isolated tests. Preview uses its separate identity and `FRAMESHIFT_PREVIEW_DATA_DIR` override.

Use **Export SQLite backup** before replacing data or downgrading. Backups contain private journal records; keep them private. Close the app before restoring a backup and preserve the existing database and WAL/SHM files until recovery is verified. Saved WebView layouts are separate from the SQLite backup. Never edit game journals to repair the application or replace production data with a Preview database.

## Documentation and attribution

- [Changelog](CHANGELOG.md) · [User guide](docs/USER-GUIDE.md) · [Preview guide](docs/PREVIEW.md)
- [Explorer operations](docs/explorer-operations.md) · [Exobiology Intelligence](docs/exobiology-intelligence.md) · [Powerplay sources](docs/powerplay-sources.md)
- [Architecture](ARCHITECTURE.md) · [Privacy configuration](docs/API-CONFIGURATION.md) · [Updates](docs/UPDATES.md)
- [Data provenance](docs/DATA-SOURCES.md) · [Ship catalogue notices](data/SHIP-CATALOG-NOTICES.md) · [Coriolis licence](data/CORIOLIS-LICENSE.md)

Elite Dangerous and associated game assets belong to Frontier Developments. FrameShift Command is an independent companion app. Bundled artwork is illustrative and does not establish a ship's live paint job or fitted weapons. Use the Preview validation report for the current candidate.
