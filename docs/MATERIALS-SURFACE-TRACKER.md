# Materials inventory and Surface Tracker

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


## Integration plan

1. Reuse the versioned EDCD/FDevIDs material catalogue, real journal counts, existing build budgets, trade planner and watchlist. Add a responsive family/grade grid and centered accessible details dialog.
2. Bundle a small attributed location reference with explicit compatibility, report dates and confidence. Keep personal locations separate in existing SQLite JSON preferences. Missing coordinates and distances remain unknown.
3. Reuse the existing directory watcher and Status.json reconciliation. Add session/system attribution and telemetry availability; do not add a second parser. Verify overwrite, partial-write, removal and recovery behavior.
4. Add deterministic spherical navigation functions and explicit wrong-system/body, waiting, active, arrived and lost states. Do not infer radius or interpolate movement.
5. Open a dedicated Tauri WebviewWindow for the compass, sharing the backend snapshot and per-profile saved target. Persist position, size and settings without focus changes on updates. Reuse SQLite preferences additively; no destructive schema migration.
6. Test mathematics, inventory/modal behavior, telemetry, isolation, window synchronization, layouts and packaged Windows behavior with synthetic journals only. Preserve the released dashboard and production update feed.

## Implemented behavior

The existing Materials feature now has one selected Raw/Manufactured/Encoded tab, complete catalogue families and ascending grade columns. Raw has no G5 control. Standard capacities are per material; special non-tradable limits remain unknown. Zero is derived only from a recorded category snapshot, while missing evidence is shown as `?`. Search, grade, family, owned/missing/watchlist filters and sorting persist per Commander/mode. Saved builds and additional active engineering goals contribute their real remaining budgets, without counting a linked build twice. Cargo, Odyssey records and the original trade planner remain available.

Click a tile to open its centered, scrollable native HTML dialog. It traps focus, supports Escape/X, preserves grid width and scroll position, and restores focus to the tile. Best Locations, Details, Used In, Traders and Notes provide supported acquisition information. Systems and coordinate pairs copy only their own values; bodies are plain text. Clipboard errors are visible. The Traders section can perform the existing consent-gated Spansh search; no external query runs during replay. HGE actions open the correct candidate material, with no surface target fabricated for a signal.

Curated locations retain source URLs, original report dates, game compatibility and confidence. Two Polonium areas demonstrate independent selection on one body. Older reports show Needs Verification. Personal verified sites are explicitly marked and stored separately, and can be removed without altering the reference. Four fixed stellar positions were obtained from the public EDSM API so ordinary system distances can be calculated offline. Personal systems without coordinates remain at an unknown distance until journal evidence is available. See [reference provenance](../data/MATERIAL-LOCATIONS-SOURCES.md).

The tracker is a separate `surface-tracker` Tauri WebviewWindow, created by an asynchronous command to avoid the Windows WebView2 creation deadlock. It receives backend state events, stays available across page changes and never focuses itself on telemetry updates. Compact mode, optional always-on-top, minimize/restore, close/reopen and saved geometry are supported. Geometry uses physical monitor work areas and falls back to centering when a saved monitor is unavailable. Drag/resize persistence is throttled and flushed on close.

The existing directory watcher handles Status.json replacement with an 80ms notification debounce. Partial JSON is retried; missing/unreadable status is marked unavailable and unchanged content can recover. Session and system tags prevent a previous Commander/body context being reused. Planetary navigation requires HasLatLong, a matching active Commander/system/body, valid coordinates and heading, and telemetry no more than 60 seconds old. Position is not interpolated. Bearing follows a spherical initial-bearing formula; distance uses haversine and the observed PlanetRadius in metres. Without radius, bearing remains possible and distance stays unavailable. Coincident/antipodal bearings are explicitly indeterminate. Live-terrain targets are not enabled for Legacy profiles.

Settings default to a 100m arrival threshold (configurable 10–1,000m) and no automatic reopening. Reaching the coordinates does not establish a material deposit. Stop Tracking clears the active target; selecting another site replaces it. Targets, personal sites and view preferences are separate for Commander, Live/Legacy and simulated replay. Tracker appearance settings apply to the application. Existing SQLite JSON preferences are reused additively; no destructive schema change or new competing journal parser is introduced.

## Using the preview

Build: `scripts/build-materials-preview.ps1`.

Preview version: `0.4.0-preview.3`; identity: `com.frameshift.command.materials-preview`.

Install the **FrameShift Command Materials Preview** installer from `.tools/materials-build/`. It can run beside production and the earlier engineering preview. It uses a separate SQLite database, WebView namespace and settings. No signing key is loaded and its updater plugin is disabled. It does not replace the production installation or publish a production feed.

1. Launch the preview and connect the existing Elite Dangerous journal directory using the normal application controls. Those game files are read only.
2. Open Materials, choose a type or filter, and click a material.
3. Select a supported surface location and click Track Location. A Windows tracker opens independently; browser replay can only preview it within the page.
4. Travel to the target system/body. The tracker displays travel/waiting states until genuine matching planetary telemetry is available. It works during approach, in an SRV or on foot when those fields are supplied.
5. Use the tracker controls for compact mode, always-on-top, arrival threshold or optional restore-on-start. Close it normally and reopen it using the Surface Tracker button. Stop Tracking clears the target.

To roll back, close/uninstall the separately named preview and open the existing production app. Production data has not been migrated into or overwritten by the preview. Plans/personal sites created in the preview remain in its separate namespace.

## Verification

- 296 frontend tests cover inventory/families/limits, filters, build/goal budgets, source validation, spherical calculations, telemetry states, wrap/poles/antipodes, missing radius, freshness and recovery, plus complete bundled-artwork coverage, 50 individual manufactured item images and fallback behavior.
- 39 Rust tests pass, including Status.json overwrite/partial write/removal/recovery and session isolation, alongside the existing inventory/history/replay regressions.
- Browser coverage includes all requested resolutions plus the supported minimum, modal focus and width, exact clipboard content/failure behavior, personal sites and the correct HGE handoff. Existing navigation, planner, dashboard, mining, engineering, stored-module and model flows are retained.
- All 38 browser checks pass in the artwork update's full run, including every material illustration, individual manufactured images in tiles and details, three artwork viewports and failed-image recovery. The existing Materials checks still cover every supported viewport.
- The production frontend builds successfully. The isolated Windows NSIS preview is built and exercised with synthetic journals and Status.json only.
- [Native verification](materials-surface-native-verification.json) records actual outer/client dimensions, floating-window behavior and restart/isolation checks. Screenshots are in `docs/screenshots/materials-surface-native/` and the `materials-trader-*` / `materials-surface-dialog-*` images.
- [Preview artifact metadata](materials-preview-build.json) records the exact source commit, installer/executable SHA-256 hashes and separate application identity. Core commits: `f8d9c6f` (reference/navigation model) and `8190f02` (UI/native integration).

Regenerated screenshots for unrelated regression flows were preserved in a local Git stash named `Preserve regenerated regression screenshots from Materials feature QA`; the feature commits include only the new Materials and tracker screenshots.

The artwork updates preserve unrelated regenerated outputs in recoverable stashes named `Preserve regenerated unrelated screenshots from material artwork QA` and `Preserve unrelated regression screenshots from individual manufactured artwork QA`. [Artwork documentation](MATERIAL-ARTWORK.md) records the 66 illustrations covering all 137 materials, including 50 individual standard manufactured items, local storage, prompt provenance and image validation.

## Known limitations

The farming reference is intentionally small. Historical community coordinates have not been personally re-surveyed in the current game build, and their original dates remain visible. It is not a universal farming-site database; unsupported materials receive acquisition guidance and an explicit empty state. No deposit, reserve quality, yield or HGE is guaranteed. Planetary distance requires an actual radius. Stored older inventories without a category-snapshot marker retain unknown values until a new Materials event is read. Special-material capacities remain unknown until independently verified.

Automated Windows tests use synthetic telemetry and the host's available monitors. Physical multi-monitor arrangements, non-default DPI, and live-game acceptance on the user's monitor still need user testing. The tracker validates and restores positions against available monitor work areas, but the tests do not substitute for that physical setup. Windows Authenticode signing is not configured. The preview is not published to the public update feed and has not been merged into master.
