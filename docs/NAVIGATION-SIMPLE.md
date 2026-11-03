# Simple Spansh route tracker

Available in stable **0.12.1** and combined Preview **0.12.1-preview.5**. The user authorised stable promotion on 3 November 2026. All combined Preview features, including the full-width Combat panel, are retained.

## Use

1. Calculate a route in Spansh and download its completed Neutron Plotter or Fleet Carrier result as **JSON** (recommended) or English CSV.
2. In Navigation choose **Import Spansh file**, check its ordered stops and optionally rename it.
3. Choose **Save & track**. Alternatively, **Save for later** adds it to the library without changing the tracked route.
4. Use **Copy next system** while travelling. Matching ship/carrier arrivals update the route automatically. **Pause** and **Resume route** retain progress.
5. Select any saved route to inspect it. Selection alone does not change the route being tracked. A shortcut returns to the tracked route when another saved route is being viewed.

The saved-route library stays alongside the tracker on wide windows and moves above it on narrow windows. Next system, reached count, progress and remaining distance are prominent. The ordered list scrolls independently, shows arrival/manual/next/upcoming states, preserves repeated systems and keeps multi-digit row numbers horizontal. Large routes initially render 50 rows with Show 50 more.

**Route actions** contains rename, export, deletion of inactive routes and manual corrections. **Mark reached** is for a missed arrival, not an automatic claim that the destination was reached. The small gear opens the existing optional HUD settings. Its visibility, shortcuts, saved preferences and Settings handoff remain supported.

Separate planner-mode tabs, manual origin/destination/via forms, coordinate lookup forms and range/fuel/calculation configuration are removed from the workspace. Existing saved routes, progress and hidden underlying preferences are retained; no database migration is required. The route-history data remains stored without a dedicated workspace tab.

## Import and tracking boundaries

The existing [file-format adapter and limits](NAVIGATION-IMPORT.md) are preserved, including local-only file reads, validation, unknown optional data, exact waypoint order, safe system addresses and 2 MB / 2–2,000-system limits. Ambiguous CSV requests a Spansh JSON export rather than adding a route-type selector. Unsupported Galaxy Plotter/exploration files remain rejected; no route is recalculated or missing jump invented.

Choosing Track is now the explicit action that enables the displayed itinerary. The additive backend `track` action retains existing progress, range and vehicle checks; older `activate` callers keep their separate review requirement. Importing or selecting a route alone does not activate it. A failed activation leaves it saved and reports the error. Commander/replay changes and unmounts cancel unfinished UI import/tracking sequences. The game and source journal files remain read-only.

## Checks and install

TypeScript, **738 frontend tests**, **151 backend tests** (one local benchmark ignored) and **18 browser cases** passed. Cases cover all four Spansh file combinations, portable JSON/export compatibility, malformed/ambiguous files, profile-switch races during read/save, preserved progress, pause/resume/rename/corrections, eight supported window sizes and the HUD. [Packaged Windows acceptance](navigation-simple-native.json) covers file import, real journal arrival tracking, profile/replay isolation and restart using synthetic isolated data. Installer execution and live gameplay remain manual acceptance.

For stable, use the [official v0.12.1 installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.1) or check for updates in Settings. For Preview testing, close Preview and run `.tools/preview/delivery/FrameShift Command Preview_0.12.1-preview.5_x64-setup.exe`. This upgrades the existing combined Preview identity, separate from production. Roll back by closing Preview and reinstalling the previous saved installer; the saved data format is unchanged.

![Primary half-screen view](screenshots/navigation-simple/tracker-1080x960.png)

![Narrow view](screenshots/navigation-simple/tracker-560x600.png)
