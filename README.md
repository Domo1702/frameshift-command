# FrameShift Command 2.0.4

**Your local-first cockpit companion for Elite Dangerous: Odyssey.**

FrameShift Command turns your read-only game journals into a live command dashboard, with exploration, mining, combat, engineering, navigation, fleet and Powerplay tools. It runs locally on Windows and Linux, with optional community intelligence and Elite Intel voice integration.

[![Release](https://img.shields.io/github/v/release/Domo1702/frameshift-command?label=Release)](https://github.com/Domo1702/frameshift-command/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Domo1702/frameshift-command/total?label=Downloads)](https://github.com/Domo1702/frameshift-command/releases)

## Download v2.0.4

All packages below are for x64 / x86_64 PCs.

| Platform | Package | Download |
| --- | --- | --- |
| Windows 10/11 | NSIS setup | [Windows x64 EXE](https://github.com/Domo1702/frameshift-command/releases/download/v2.0.4/FrameShift.Command_2.0.4_x64-setup.exe) |
| Debian, Ubuntu and compatible distributions | DEB | [Linux DEB](https://github.com/Domo1702/frameshift-command/releases/download/v2.0.4/FrameShift.Command_2.0.4_amd64.deb) |
| Fedora and compatible RPM distributions | RPM | [Linux RPM](https://github.com/Domo1702/frameshift-command/releases/download/v2.0.4/FrameShift.Command-2.0.4-1.x86_64.rpm) |
| Other compatible Linux distributions | AppImage | [Linux AppImage](https://github.com/Domo1702/frameshift-command/releases/download/v2.0.4/FrameShift.Command_2.0.4_amd64.AppImage) |

[Release notes and all assets](https://github.com/Domo1702/frameshift-command/releases/tag/v2.0.4) · [SHA-256 checksums](https://github.com/Domo1702/frameshift-command/releases/download/v2.0.4/SHA256SUMS.txt) · [Previous releases](https://github.com/Domo1702/frameshift-command/releases)

## What's new in 2.0.4

- **Compare commodity markets.** See which stations can fill an order or buy a full load, compare demand and travel distance, and inspect conflicting reports.
- **Track prices locally.** Opt in to market history to chart observations and check earlier reports against your docked market. [Read the Commodities guide](docs/COMMODITIES-2.0.4-USER-GUIDE.md).
- **Plan cargo and routes.** Compare demand-limited revenue, refine saved alerts and export market evidence.

## FrameShift Command 2.0 features

- **Multilingual cockpit:** switch interface language at runtime, with localized game terminology, search, notifications and overlay captions.
- **Supertonic 3 voices:** local multilingual speech with separate interface and speech language choices. Install the verified voice runtime and model through Voice library; subsequent use can be offline.
- **Tactical HUD:** dedicated native cockpit overlays and supported optional VR integration, with navigation, combat, mining and exobiology information. Availability and display behavior depend on the platform and runtime.
- **Expanded Elite Intel integration:** open FrameShift pages, ask about routes, builds, engineering, engineers, Powerplay targets and HGE, and access Tactical HUD controls using a compatible Elite Intel version.
- **Journal and workspace improvements:** improvements to journal processing, localized search and existing operational workspaces.

## Your command centre

| Workspace | What it provides |
| --- | --- |
| Dashboard | Commander, ship, current system and station data, contextual information and discovery alerts |
| Navigation | Spansh route imports, saved routes, progress tracking and next-system copying |
| Exploration & Exobiology | Scan findings, sample tracking, surface tools, EDSM coverage and conditional earnings estimates |
| Mining & Commodities | Live prospector and refinement data, resource and market search, cargo-aware trade tools |
| Combat | Recorded target, ship and shield status, bounties, sessions and history |
| Materials & Engineering | Inventory, shortages, trade planning, engineer unlock and progression guidance |
| Ships & Builds | Fleet and loadouts, engineering drafts, stored modules, saved builds and comparison |
| System Search & HGE | System, station and outfitting search, faction-condition candidates and evidence labels |
| Fleet Carrier | Recorded carrier status, services, tritium, capacity, jump history and countdown overlay |
| Powerplay | Pledge, rank, merits, activity, targets and optional community intelligence |
| Missions | Mission tracking, status and destination planning |

## Languages

| Language | Interface and speech |
| --- | --- |
| English | English |
| Deutsch | German |
| Français | French |
| Español | Spanish |
| Русский | Russian |
| Português (Brasil) | Brazilian Portuguese |

Choose your language in **Settings → Language & Voice**. Translations are available in all builds; native-speaker review remains pending for the five translated languages. Please report wording issues.

## Elite Intel integration

FrameShift can optionally connect to a compatible Elite Intel 2.0 build over a local connection.

1. Start Elite Intel.
2. In FrameShift, open **Settings → Integrations → Elite Intel**.
3. Enable the connection and confirm the status is **Connected**.
4. Use the supported voice tools for FrameShift pages, routes, engineering, builds, HGE, Powerplay and Tactical HUD.

When the connection is ready, Elite Intel voices FrameShift announcements by default, avoiding overlapping speech. Otherwise, FrameShift can use its own Supertonic voice. The integration starts disabled and can be disconnected at any time.

## Installation and updates

**Windows:** Close FrameShift, back up your existing production profile, and run the NSIS installer. Microsoft Edge WebView2 is required; the installer can download it if necessary. Existing updater-enabled Windows installations can check **Settings → Data & Updates → Application Updates**. Version 2.0.1 and later use the [FrameShift Command releases](https://github.com/Domo1702/frameshift-command/releases/latest); version 2.0.0 installations still need the one-time legacy-feed bridge or a manual install. Windows updater artifacts are signed with the original application key; Windows Authenticode signing is not configured.

**Linux:** Install the matching DEB or RPM using your distribution's package manager, or make the AppImage executable and launch it. WebKitGTK 4.1, GTK 3 and applicable graphics libraries are required. Linux updates are manual. Compatibility depends on your distribution, dependencies, display server and compositor.

**First launch:** Select your Commander and connect your Elite Dangerous journal through **Settings → Journal Connection**. Windows normally uses `%USERPROFILE%\Saved Games\Frontier Developments\Elite Dangerous`. Linux can discover Steam/Proton journals; if necessary, select the journal folder manually in the Proton prefix. Node.js, Python and a separate server are not required.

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
| `master` | Stable production source for FrameShift Command 2.0.4. |
| `2.0.0` | Development source branch retained for history. |
| `2.0.1` | Patch development branch. |
| `2.1.0` | Feature development branch. Changes here are outside the 2.0.4 release. |
| `preview` | Shared Preview channel with an isolated application and profile. |
| [FrameShift Command](https://github.com/Domo1702/frameshift-command) | Source, stable releases and production updater channel. |

Production promotion requires explicit user release approval. Build the combined test application on Windows with `npm run desktop:preview`. Preview uses the `com.frameshift.command.preview` identity, separate data and WebView storage, and disables production update installation. [Shared Preview guide](docs/PREVIEW.md)

## Voice announcements

Supertonic 3 provides FrameShift’s opt-in offline voice announcements on Windows and Linux. The voice library preserves per-category settings, editable samples, CPU generation, bounded audio caching and Windows output routing. The verified model and runtime can be installed on request or imported offline. FrameShift Command includes six Supertonic speech locales. See the [localization platform matrix](docs/localization/LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) for tested environments. [Setup and limits](docs/local-ai-voices.md)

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

## Validation and platform limitations

The [2.0.3 production build](https://github.com/Domo1702/frameshift-command/actions/runs/52010872567) passed package resource checks and native HUD tests on Windows and Linux. The build verified the DEB and RPM versions and extracted all four packages for inspection. End-to-end upgrades and interactive installation were not tested for 2.0.3. Linux audio, in-game overlays and native-speaker review still need manual verification.

Earlier Preview testing covered 36 language combinations and playback in six languages. [Phase L8 report](docs/localization/LOCALIZATION_PHASE_L8_REPORT.md) · [Release readiness](docs/localization/LOCALIZATION_RELEASE_READINESS.md)

## Local data and recovery

**Settings → Data & Updates → Database & Diagnostics → Read diagnostics** shows the database path. Production uses the application-data directory for `com.frameshift.command`; `FRAMESHIFT_DATA_DIR` overrides it for isolated tests. Preview uses its separate identity and `FRAMESHIFT_PREVIEW_DATA_DIR` override.

Use **Export SQLite backup** before replacing data or downgrading. Backups contain private journal records; keep them private. Close the app before restoring a backup and preserve the existing database and WAL/SHM files until recovery is verified. Saved WebView layouts are separate from the SQLite backup. Never edit game journals to repair the application or replace production data with a Preview database.

## Documentation and attribution

- [Changelog](CHANGELOG.md) · [User guide](docs/USER-GUIDE.md) · [Preview guide](docs/PREVIEW.md)
- [Explorer operations](docs/explorer-operations.md) · [Exobiology Intelligence](docs/exobiology-intelligence.md) · [Powerplay sources](docs/powerplay-sources.md)
- [Architecture](ARCHITECTURE.md) · [Privacy configuration](docs/API-CONFIGURATION.md) · [Updates](docs/UPDATES.md)
- [Data provenance](docs/DATA-SOURCES.md) · [Ship catalogue notices](data/SHIP-CATALOG-NOTICES.md) · [Coriolis licence](data/CORIOLIS-LICENSE.md)

Elite Dangerous and associated game assets belong to Frontier Developments. FrameShift Command is an independent companion app. Bundled artwork is illustrative and does not establish a ship's live paint job or fitted weapons. See the production release procedure for final package verification.
