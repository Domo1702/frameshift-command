# Dashboard ship console — private preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Implemented on `codex/dashboard-ship-console`, based on the completed private 0.4.0 source commit `af21022087517b47229e644587437957cdfcf6b4`. Production remains 0.4.0. This work does not change the public release feed or merge into master.

## Delivered behavior

The dashboard contains four main sections, in order: **Commander / Ship**, **Current System**, **Station Docked At / Current Location**, and **AI Search / Assistant**. The existing navigation, status bar, ship imagery, Commander readings, Current System structure, source information and specialist pages are retained. HGE and Mining searches continue in their dedicated pages instead of permanent dashboard summaries.

The Commander panel keeps its existing hull-specific cinematic → matching photograph → matching SVG → neutral fallback. Real journal ship swaps update identity before the next Loadout where ShipType is supplied. Unsupported ships remain explicit. Jump range, burst DPS and calculated shield capacity retain their original calculation and availability rules.

System background selection advances only for a different observed system. It persists per Commander, remains stable across ordinary updates and restarts, and is protected against historical backfills changing the image for the current location. The new background sits behind existing ship imagery; opaque portions of original cinematic ship scenes intentionally remain intact.

The station panel expands for a verified current docked or station-on-foot observation and collapses after departure. It shows recorded station identity, type, system, arrival distance, faction, allegiance, government, economy, state, landing pads and services where known. Taxi/settlement transitions and restart reconstruction are covered. Unknown values remain unknown.

Journal service identifiers map to consistent SVG icons. Generic MaterialTrader/TechnologyBroker flags do not identify subtypes. Missing station details and explicit subtypes may be supplemented by a matching, current, opted-in EDSM report; system, MarketID/name, source and age checks apply. Community evidence stays labelled. An explicit empty journal service list remains authoritative. Customize controls whether unlisted services are hidden or displayed as disabled **Not listed** indicators. Supported service links open the existing specialist pages.

Temporary banners overlay the page without shifting it. Amber identifies predictions and ordinary/reported opportunities; red requires a live journal-confirmed HGE or an actual hotspot with matching validated Pristine reserve evidence. Pristine reserves alone do not qualify. At most two banners are visible, each for three seconds of visible time, with priority queueing, manual dismissal, duplicate protection, restart/replay isolation and contextual HGE/Mining navigation.

AI input and suggestion chips hand off to the existing optional Assistant. No API key is needed for the console, artwork, station observations or journal functions. Core functions work offline.

## Preserved data and settings

The existing database schema and retained journal records remain. A one-time scoped reconstruction adds only station/artwork metadata and missing ship identity; balances, materials, saved builds, goals, plans and checkpoints are not replayed into the existing state.

UI layout version 5 archives the exact previous current and saved layouts, and retains navigation/text preferences, favorites, search radii, material preferences and alert settings. Customize can export the local layout archive, save/load console spacing and service preferences, or reset the compact four-section layout.

See the [preservation audit](DASHBOARD-CONSOLE-AUDIT.md) and [original asset hashes](dashboard-console-preserved-assets.json). All **257 original public assets and 186 original reference images** passed byte-for-byte verification after QA. Regression screenshots generated over original references were saved recoverably in a local Git stash, and the original references restored.

## Artwork

All **30 new original raster backgrounds were generated using the installed built-in image-generation tool**: ten systems, ten orbital facilities and ten surface settlements. They are local optimized WebP files under `public/art/console/`, each 1600×600, approximately 3.5 MB combined. No original image was overwritten. Only the currently selected scenes load; asynchronous image decoding and neutral/local fallbacks handle failures.

The [asset manifest](../data/dashboard-backgrounds.json) records filenames, categories, exact prompts, hashes, dimensions, intended uses and generation/source information. These are thematic illustrations, not photographs of a particular real in-game station or system. Unknown facility types receive a neutral treatment. Existing suitable artwork and ship mappings remain available.

Two additive SVG alert treatments provide amber/red backgrounds; four distinct existing Lucide SVG symbols identify HGE information, confirmed HGE, ordinary mining and pristine mining. Existing station, service and trader symbols are reused and consistently sized. No unrelated stock images or new unverified ship model were substituted.

[View all 30 backgrounds](artwork-previews/console/background-collection.jpg) · [supplied visual reference](artwork-previews/console/user-reference.png)

## Validation results

| Check | Result |
| --- | --- |
| TypeScript and preview frontend build | Passed |
| Frontend unit/component tests | **308 passed**, 42 files |
| Rust backend tests | **42 passed** |
| Complete Edge browser suite | **42 passed**, 17 files |
| Native Windows/WebView acceptance | **Nine sizes passed**; no horizontal overflow or clipped controls |
| Original asset preservation | **443 entries unchanged** |
| Windows optimized NSIS preview build | Passed; installer approximately 46.6 MiB |

The browser suite covers every existing specialist page, cinematic hull mapping/failure fallbacks, both primary layouts, large text/long identities, missing data/provider errors, four-section ordering, Copy/Assistant actions, community subtype identity checks, surface/departure handling, alert overlay/context, layout migration and persistence. Existing engineering, materials, tracker, planning and replay flows remain covered.

The native test uses isolated synthetic journal files and SQLite/WebView storage. It appends real journal-shaped events through the existing ingestion pipeline and verifies UI → native command/journal ingestion → stored projection → snapshot → rendered values. It exercises live credits, ship swap, system artwork stability/rotation, docking/on-foot/taxi/departure, station services, both Commanders, four banner classifications, three-second dismissal, navigation, restart/persistence and replay isolation. The synthetic input journal hash remains unchanged, and the complete live state remains identical after leaving replay. Clipboard calls use a capture stub to verify exact content without replacing the user's clipboard.

The native fixture and [machine-readable verification](dashboard-console-native-verification.json) contain synthetic data only. Reproduction: `npm run check`, `npm test`, `npm run test:ui`, and, after loading `scripts/rust-env.ps1`, `cargo test --manifest-path src-tauri/Cargo.toml --offline`. Build with `scripts/build-console-preview.ps1`; native acceptance uses `node scripts/console-dashboard-smoke.mjs` and a copied preview executable in the ignored `.tools/console-preview/` directory. `node scripts/dashboard-assets.mjs` checks preservation.

## Actual Windows screenshots

The outer window and client dimensions below were measured by the native driver. Client images exclude the Windows frame/title bar. The five `window-*.png` files include the actual native title bar and full window.

| Requested outer window | Measured WebView/client | Screenshot |
| --- | --- | --- |
| 1920×1080 | 1904×1041 | [Native window](screenshots/console/native/window-1920x1080.png) |
| 1600×900 | 1584×861 | [Native window](screenshots/console/native/window-1600x900.png) |
| 1366×768 | 1350×729 | [Native window](screenshots/console/native/window-1366x768.png) |
| **1200×960** | **1184×921** | [Primary native window](screenshots/console/native/window-1200x960.png) |
| **1080×960** | **1064×921** | [Existing primary window](screenshots/console/native/window-1080x960.png) |
| 900×900 | 884×861 | [Client](screenshots/console/native/client-900x900.png) |
| 760×1000 | 744×961 | [Client](screenshots/console/native/client-760x1000.png) |
| 1080×1920 | 1064×1881 | [Full portrait client](screenshots/console/native/client-1080x1920.png) |
| 576×639 minimum outer | 560×600 minimum client | [Minimum client](screenshots/console/native/client-576x639.png) |

All four sections, including AI search, fit both primary targets with the populated twelve-service fixture. Short landscape/minimum windows use normal vertical scrolling; no sections are stretched to fill taller windows. Large text, extra services or longer real names can require vertical scrolling.

[1200×1920 monitor-layout composition](screenshots/console/monitor-layout-1200x1920.png) places the **actual unscaled 1200×960 native capture** in the top half and clearly labels the lower half outside the app. It is an evidence composition, not a photograph or capture of the user's physical desktop. `scripts/console-monitor-layout.py` reproduces it.

Additional live-flow captures: [amber HGE](screenshots/console/native/hge-predicted.png), [red HGE](screenshots/console/native/hge-confirmed.png), [amber mining](screenshots/console/native/mining-information.png), [pristine mining](screenshots/console/native/mining-pristine.png), [surface/on-foot](screenshots/console/native/settlement-on-foot.png). Browser regression captures are in `screenshots/console/`.

## Install the isolated preview

The local test installer is `.tools/console-preview/FrameShift Command Console Preview_0.5.0-preview.1_x64-setup.exe`. The portable executable beside it is `FrameShift-Command-Console-Preview.exe`. File hashes, sizes and source commit are in the [build receipt](dashboard-console-preview-build.json). These local binaries are ignored by Git and are not a public update.

1. Run the **Console Preview** installer, keeping its separate default installation folder. Launch **FrameShift Command Console Preview**.
2. Configure the journal directory in the preview or use replay for an offline look. Journals are read without modification. The preview reconstructs its own data; it does not copy the production database or saved layouts automatically.
3. Verify the **PREVIEW 0.5.0-preview.1** badge. Optional provider consent and AI configuration are separate from production.

The preview identity is `com.frameshift.command.console-preview`. It has separate SQLite, layout/local storage and WebView data. Production automatic update installation and updater artifacts are disabled for this build; the production app's updater remains intact. The installer is not Authenticode signed. No signing secrets, API credentials or real journals are included.

**Rollback:** close or uninstall **Console Preview**, then reopen the existing production app. Keep the production installation and its data directories. Preview data may be left in its own directory; removing it is optional and is not needed to return to production.

## Practical limits and remaining acceptance

- Station services are observations; real availability can change. Unknown subtype, distance, state or pads are displayed conservatively. Community provider contracts were tested with representative matched/mismatched reports, not live external API calls.
- Actual AI provider responses require the user's optional configuration. Input, navigation and existing integration are verified; no paid AI call was made during QA.
- Existing ship telemetry remains dependent on recorded modules and supported calculations. New fields from the mock-up are not fabricated.
- Only the tested Windows environment/DPI is automated. Physical multi-monitor placement and other DPI/scaling settings remain user acceptance checks.
- The existing frontend chunk-size warning remains. The optimized Windows preview build passed.
- This is a private test preview. Public release, production update-feed changes and merging to production require a separate user instruction after testing.
