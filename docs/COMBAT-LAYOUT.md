# Movable Combat panels

Introduced in combined Preview **0.12.1-preview.2**, on `preview`. Since **0.12.1-preview.4**, My Ship is pinned full-width above the five movable cards. Existing below-card order is retained; earlier saved positions for My Ship do not move it from the top. [Current design and checks](COMBAT-COMMAND.md). Stable/public v0.12.0 is unchanged.

In **Combat Operations → Live Combat**, choose **Arrange panels**. Drag a panel's dotted handle onto another panel to move it there, or use its earlier/later arrow buttons. A focused handle also accepts arrow keys; Escape exits arrangement mode. Choose **Done arranging** when finished.

Use **Cockpit settings → Show history** (or Show activity / Show loadout) to hide an optional panel. Remaining panels close the gap automatically. An odd final panel fills the whole row, and narrow windows use a single column. Restoring a panel puts it back in its saved relative order. **Reset panel order** restores the default order without changing which panels are visible.

Order is saved in the existing preferences database, separately for each Commander and live/replay mode. Visibility continues to use the existing cockpit preferences. No database migration is required. Save failures leave the visible arrangement intact and provide a retry button. Writes are serialized to preserve rapid successive moves. Journal updates do not reset the layout.

Five movable panels: Current Scanned Target, Combat Session (including activity chart), Recent Combat Events, Recent Scans, and Weapon & Utility Loadout. My Ship and the temporary combat warning remain full-width and are not draggable. Other Combat tabs and Mining layouts are unchanged. These are ordered grid positions, not freely floating overlapping windows.

Panel handles use captured pointer movement, including edge scrolling, so they work in Windows WebView without changing the app's native file-drop handling. Keyboard and arrow-button controls remain available.

## Initial Preview 2 validation

TypeScript, **735 frontend tests** and **17 browser cases** passed. Browser coverage checks real mouse dragging, keyboard moves, hidden-panel compaction, reset, reload persistence, live updates, Commander/replay separation, save failure/retry, serialized writes, edge scrolling, cancellation and narrow-window controls. Existing operations and ship-artwork cases also passed. The packaged Windows Preview passed real mouse dragging, hidden-panel compaction, database persistence after restart, telemetry, Commander/replay checks and read-only synthetic journals: [native acceptance report](combat-layout-native.json). Installer execution and live gameplay are not part of these automated checks.

![Arrangement controls at the primary half-screen viewport](screenshots/combat-layout/arrange-1064.png)

![Reordered panels with History hidden](screenshots/combat-layout/landscape.png)

Close Preview, then install `.tools/preview/delivery/FrameShift Command Preview_0.12.1-preview.4_x64-setup.exe`. It upgrades the existing combined Preview identity and keeps its data separate from production. To restore panel positions, use Reset panel order. To return to the previous Preview, close it and reinstall its saved installer; no journal files or production databases are changed. Physical monitor/DPI and extended gameplay checks remain manual.
