# Compact material inventory

Available in stable **0.12.2** and combined Preview **0.12.2-preview.1**. Stable promotion was authorised on 4 November 2026. The user approved the [compact-card mockup](design/materials-compact-approved.png) on 4 November 2026.

Only the individual material cards change. Raw / Manufactured / Encoded tabs, grade and stock filters, search, family headings, sorting and Trade planner remain in place. Every card, including Guardian, Thargoid and uncatalogued items, is **88 pixels high**, down from approximately 186 pixels in the primary half-screen layout. The grade stays above the small icon, with the name alongside it and an owned/maximum count. Card progress bars are removed. Favorites, details, planned shortages and unknown-stock/limit labels remain available. Longer names wrap up to three lines and keep their full accessible name and hover title.

## Inventory counting

Collected bundles can report more units than the remaining space. Previously a G3 material at 199 could become 202 after a three-unit pickup. Known tradable materials now accept only remaining space: 199 + 3 becomes 200; subsequently consuming four leaves 196. The same update path handles collection, trades, rewards and consumption across Raw, Manufactured and Encoded. Full journal snapshots remain authoritative. Guardian/Thargoid and new materials retain unknown capacities; their limits are not guessed from rarity.

A one-time repair rebuilds only material inventory from retained material journal events when a database opens. This corrects saved overflow and subsequent consumption. Other Commander state, notices, credits, builds, layouts, consent and journal offsets are preserved. Profiles without a retained full material snapshot keep their saved inventory. Development never edits journal files or directly changes the installed production database.

## Validation and installation

TypeScript and the combined Preview build, 738 frontend tests, 153 backend tests (one local benchmark ignored), and 17 browser cases passed. Browser cases cover artwork, grade placement, compact sizing across categories and alien rows, narrow layouts, filters, details, favorites and existing material interactions. Backend cases cover overflow before consumption, authoritative snapshots, unknown limits, one-time saved-inventory repair and unchanged unrelated state/preferences/offsets.

[Packaged acceptance](materials-compact-native.json) uses isolated synthetic data and the real stable executable to create old overflow, then opens the same test data with Preview to verify repair, compact layouts, profile separation, details and restart. It does not install or modify the production application. Actual gameplay remains manual acceptance.

Close Preview and run `.tools/preview/delivery/FrameShift Command Preview_0.12.2-preview.1_x64-setup.exe`. This upgrades the same shared Preview identity and retains its isolated data. Production automatic update installation remains disabled in Preview. For stable, use the [official v0.12.2 installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.2) or Settings → Check for updates.

![Raw compact cards](screenshots/materials-compact/native/raw-1064.png)

![Manufactured compact cards](screenshots/materials-compact/native/manufactured-1064.png)

![Encoded compact cards](screenshots/materials-compact/native/encoded-1064.png)
