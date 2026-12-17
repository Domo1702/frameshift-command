# Spansh Neutron and Fleet Carrier file import

File import was introduced in combined Preview **0.12.0-preview.4**. The current workflow is the simplified **0.12.1-preview.5** route tracker on `preview`. [Current UI and verification](NAVIGATION-SIMPLE.md). Stable Master, public downloads and production update installation remain unchanged.

## Use

1. Calculate the route on the Spansh website.
2. On the completed **Neutron Plotter** or **Fleet Carrier** result, download **JSON**, preferably. English CSV exports also work. JSON avoids translated column headings and preserves more fields.
3. In FrameShift Navigation choose **Import Spansh file**. Select the downloaded file directly; no manual conversion or planner-mode selection is needed.
4. Inspect **Import route**: first system/origin, destination and ordered stops. Rename it if desired. A CSV without identifying type markers requests JSON rather than guessing a vehicle.
5. Choose **Save & track**, or **Save for later** to leave the current active route intact. Select a saved route and choose **Track route** or **Resume route** later. Paused progress is retained. A finished route shows **Restart route**, which tracks it again from the start. Copy next system and the existing HUD follow the tracked route.

Cancel discards the unsaved preview. Selecting another Commander or switching replay scope clears it, including unfinished file reads. Files are read locally; no provider consent or network lookup is required to import. Source files and Elite journal files are not modified.

## Supported formats and field meanings

- Spansh Neutron JSON: completed response `result.system_jumps` or the result object itself. `system`, `distance_jumped`, `neutron_star` and supplied per-leg `jumps` become sparse waypoints. Missing jump counts remain unknown. No intermediate systems are invented.
- Spansh Fleet Carrier JSON: completed response `result.jumps` or result object itself. `name`, `distance`, `fuel_used` and `must_restock` become full jump lists. Coordinates and exact addresses are preserved when supplied.
- English CSV: quoted fields, escaped quotes, BOM and CRLF/LF supported. System/System Name/Star System headings accepted. Supported distance headings include Distance, Distance Jumped, Distance Travelled and Distance from Previous. Neutron/Neutron Star, Jumps, Fuel Used and Restock Tritium are recognized. A translated or unexpected schema reports an error or retains missing optional data as unknown; use JSON when in doubt.
- Existing FrameShift Navigation JSON remains supported and now also opens in the import preview. Imported review/progress/identity are reset before saving.

File size is limited to 2 MB and 2–2,000 systems including origin. Order and repeated systems are preserved. The importer never prepends the current ship/carrier location or silently deduplicates a return journey. Invalid numbers, rows, flags or coordinates are rejected. Imprecise numeric addresses in JSON are omitted with a warning; quoted exact addresses remain intact.

**Fuel Used** is a supplied per-jump estimate. **Fuel Remaining**, market Tritium and straight-line **Distance Remaining** are not substituted for consumption, current tank readings or travelled distance. Imported fuel is not recalculated after carrier load changes. The recorded source time is explicitly the file-import time; original calculation time is unknown. Range is unknown when not supplied by this adapter. Continue to verify the route against the original Spansh result.

This adapter supports Neutron Plotter and Fleet Carrier exports. Galaxy Plotter exports with ship fuel/injection fields, exploration body lists, incomplete jobs and arbitrary JSON layouts are rejected rather than treated as carrier routes. Existing saved Galaxy plans remain trackable and FrameShift JSON remains importable. Manual creation and in-game route import are no longer exposed in this workspace. Direct online route generation remains unavailable.

## Format verification and tests

The public [Spansh frontend](https://spansh.co.uk/fleet-carrier) was inspected on 2 November 2026. Its result controllers export Neutron `system_jumps` and carrier `jumps`, use the above distance/flag/fuel fields for CSV, and export the raw response for JSON. Asset inspected: `elite-dangerous-gui-cbc763d9064128c5ce18abeee0f3c843.js`. Public compatibility reference: [Neutron Dancer CSV support](https://github.com/dwomble/EDMC-NeutronDancer/blob/master/Router/constants.py). No third-party implementation code is bundled.

Synthetic format fixtures live under `tests/fixtures/navigation/`; no real Commander or journal data is included. TypeScript and the frontend suite passed (730 tests); 33 focused parser/navigation tests then passed with the final Galaxy-CSV rejection guard. The 16 browser cases passed, including all four planner/format combinations, old JSON export/import, explicit review, cancellation, malformed files, Commander-switch races, narrow import previews, eight existing Navigation viewport sizes and HUD controls. Two startup cases interrupted by a Vite restart passed on recheck. Packaged Windows acceptance and installer fingerprint are recorded separately in [native receipt](navigation-import-native.json).

![Carrier import preview](screenshots/navigation/spansh-carrier-import-1064.png)

## Install

Close Preview and run `.tools/preview/delivery/FrameShift Command Preview_0.12.1-preview.5_x64-setup.exe`. This updates the existing combined Preview and retains its own database and settings. Real route-file/game acceptance remains with the user.
