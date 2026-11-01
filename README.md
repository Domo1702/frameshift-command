# FrameShift Command

A local-first Windows desktop companion for **Elite Dangerous: Odyssey**, built with Tauri, Rust, SQLite, React and TypeScript. Read-only journal updates drive the orange/cyan dashboard, fleet tools, engineering planners, exploration intelligence and Powerplay workspace.

**Current stable release: v0.11.0** · [Download for Windows x64](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.0) · [Release report](docs/RELEASE-0.11.0.md)

The installed application needs no Node.js, Python or separate server. Existing updater-enabled installations can use **Settings → Check for updates**.

## Included in v0.11.0

| Workspace | Features |
| --- | --- |
| Dashboard | Commander/Ship, Current System and Station panels; contextual assistant; separate Mining/HGE/Exobiology panels; one current-system Exobiology possibility notice; mining notices grouped by body; live material storage feedback; compact sample collection cards with base/conditional bonus totals. |
| Materials & Engineering | Uniform Raw, Manufactured and Encoded material cards with grades above icons; separate Guardian/Thargoid rows; grade/search filters; watchlists, build shortages, trade planning, surface navigation, engineer progression and unlock planning. |
| Missions | Consistent mission/status rows, compact filters, responsive cards, journal-record details and an optional destination planner. |
| Ships & Builds | Recorded fleet/loadouts, stored module filters, fitting and engineering drafts, saved builds/comparison, FrameShift JSON/SLEF exchange, bundled artwork and optional local 3D models. Includes Anaconda Mk II support. |
| System Search & HGE Finder | Journal and consented community intelligence, stations/services, a polished responsive Outfitting console, nearby faction-condition candidates, evidence labels, distances and system Copy controls. Predictions do not guarantee signals or drops. |
| Mining & Commodities | Reported hotspots and prospecting candidates, planetary resource searches, cargo-aware market handoffs, Buy/Sell searches with All / Rare / Standard filters and 142 rare goods, route planning and market alerts. Source age and coverage remain visible. |
| Explorer & Exobiology | Balanced overview with aligned Current System text, grouped collapsible Findings, route import/export and a visible Known / New / Unknown discovery column. Silver-grey and soft copper-red destination names show EDSM community coverage in Overview and Active Route. Planet targets and arrival-star journal evidence remain distinct; Copy and horizontal route numbers are preserved. Includes unsold estimates, sampling, surface trackers and history. |
| Exobiology Intelligence | Audited conditions for 91 Odyssey species, with 89 yielding positive results in the bounded OD API comparison. Shared display/notification matching requires known audited conditions before automatic species naming. Includes DSS narrowing, species-inferred labels, regional/star/material conditions, observed genus evidence and optional Canonn reports. |
| Fleet Carrier | Owned-carrier artwork/identity/location, recorded tritium and capacity, service status, jump history and an independent desktop countdown overlay with saved position, scale, opacity, lock and click-through recovery. |
| Powerplay | Journal pledge, rank, merits and activity; local observations; targets/notes and bounded strategy; optional consented EliteHub Vault Intelligence with explicit evidence/coverage. |

Commander switching, separate Live/Legacy profiles, historical imports, isolated simulated replay, persistent preferences and signed automatic updates are retained. Responsive layouts support landscape windows and the primary **1080 × 960** half-screen portrait arrangement.

## Install and connect

1. Download **FrameShift.Command_0.11.0_x64-setup.exe** from the [official release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.0). Close FrameShift before running the installer. Microsoft WebView2 is required; the installer can download it if absent.
2. Launch **FrameShift Command** and connect the detected journal folder, or use **Settings → Browse → Import & watch**.
3. The usual folder is `%USERPROFILE%\Saved Games\Frontier Developments\Elite Dangerous`. Existing records import first; new journal events update the application live.
4. Select your Commander in the top bar. Enable external providers individually in Settings only if wanted.

Updater-enabled builds can install v0.11.0 in-app. Builds through 0.1.24 need a manual installation first. The installer has no Windows Authenticode signature; updater artifacts are cryptographically signed with the existing application key. Downloads require no GitHub login.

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
| `master` | Approved stable private source, currently v0.11.0. |
| `preview` | One shared development/test branch. Explorer, Exobiology and Powerplay coexist here. |
| [Public releases repository](https://github.com/Domo1702/frameshift-command-releases) | Stable installers, detached updater signatures and `latest.json`; no application source. |

Future feature work stays on `preview`. Production promotion requires explicit user release approval. Build the combined test application with `npm run desktop:preview`; its `com.frameshift.command.preview` identity, data and WebView storage remain separate from production, with production update installation disabled. Preview data is not automatically copied into stable v0.11.0. See the [shared Preview guide](docs/PREVIEW.md).

**Private Preview 0.11.1-preview.1** adds journal-backed **Live Mining** and **Combat Operations** cockpits, compact 1080×960 layouts, scoped Status telemetry, session/reset history and opt-in alerts through the existing notification/voice system. Existing Mining searches remain available. These features are under private testing; see [installation, evidence limits and screenshots](docs/operations-preview.md).

## Voice announcements

v0.11.0 adds opt-in offline Windows voice announcements and a searchable Local AI Voice Library with **28 Kokoro American/British English voices**, editable samples and independent HGE, Mining, Exobiology and Other assignments. The optional verified 148.4 MiB runtime/model pack downloads only on request and works locally without Python. Existing Windows voices and SAPI/GoXLR routing remain available, with explicit fallback, cancellable CPU generation and bounded cached audio. No voice or paid/cloud service is enabled automatically. Piper, Qwen, local-server and GPU speech engines are not integrated. See [setup and limits](docs/local-ai-voices.md).

Current System Discoveries has [saved vertical resizing](docs/discovery-resize.md). The [Fleet Carrier companion](docs/carrier-companion.md) adds an owned-carrier overview, last-recorded services and a separate movable desktop jump countdown. Its clock continues while FrameShift runs without new journal updates, but expiry awaits actual confirmation.

## Development

Requirements: Node.js 22.12+ (validated with Node 24), npm, Rust 1.90+ with MSVC, Visual Studio C++ Build Tools/Windows SDK and Microsoft WebView2.

```powershell
npm ci
. .\scripts\rust-env.ps1
npm run desktop:dev
```

`npm run dev` runs a simulated browser version without native journal or credential access.

```powershell
npm run check
npm test -- --maxWorkers=2
npm run test:ui -- --workers=2
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-rust.ps1
npm run desktop:preview
```

Build a signed stable installer with `scripts/build-desktop.ps1`. Publishing requires the original updater signing key; never replace it for existing clients or commit signing material. See [building and publishing updates](docs/UPDATES.md).

Browser tests use Microsoft Edge. Native smoke scripts use Tauri WebDriver and a matching Edge WebDriver, writing synthetic journals and isolated databases under ignored `.tools/` directories. Set `TAURI_DRIVER` and `EDGE_DRIVER` when needed. The update smoke checks/downloads signed artifacts without executing installation.

## Validation

The release retains the combined Preview 6 functionality. TypeScript, the signed Windows build, **686 frontend tests, 133 stable-feature native tests (two ignored), and 16 targeted browser checks** passed. Packaged checks verified stable identity, game-closed carrier display/countdown, saved position and restart, Commander/replay isolation and an isolated v0.10.10 data upgrade. The original updater key verifies the installer and rejects tampering; v0.10.10 detected v0.11.0, verified the signed download and preserved preferences; v0.11.0 correctly reports no newer release. Installation was not executed. See [release acceptance](docs/RELEASE-0.11.0.md). Screenshots/workloads are synthetic; actual-game fullscreen and physical dragging/passthrough retain documented limits.

## Local data and recovery

**Settings → Read diagnostics** shows the database path. Production uses the application-data directory for `com.frameshift.command`; `FRAMESHIFT_DATA_DIR` overrides it for isolated tests. Preview uses its separate identity and `FRAMESHIFT_PREVIEW_DATA_DIR` override.

Use **Export SQLite backup** before replacing data or downgrading. Backups contain private journal records; keep them private. Close the app before restoring a backup and preserve the existing database and WAL/SHM files until recovery is verified. Saved WebView layouts are separate from the SQLite backup. Never edit game journals to repair the application or replace production data with a Preview database.

## Documentation and attribution

- [Current release](docs/RELEASE-0.11.0.md) · [User guide](docs/USER-GUIDE.md) · [Preview guide](docs/PREVIEW.md)
- [Explorer operations](docs/explorer-operations.md) · [Exobiology Intelligence](docs/exobiology-intelligence.md) · [Powerplay sources](docs/powerplay-sources.md)
- [Architecture](docs/ARCHITECTURE.md) · [Privacy configuration](docs/API-CONFIGURATION.md) · [Updates](docs/UPDATES.md)
- [Data provenance](docs/DATA-SOURCES.md) · [Ship catalogue notices](data/SHIP-CATALOG-NOTICES.md) · [Coriolis licence](data/CORIOLIS-LICENSE.md)

Elite Dangerous and associated game assets belong to Frontier Developments. FrameShift Command is an independent companion app. Bundled artwork is illustrative and does not establish a ship's live paint job or fitted weapons. Historical version-specific documents describe their original builds; use the v0.11.0 report for current release acceptance.
