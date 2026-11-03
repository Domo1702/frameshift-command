# FrameShift Command v0.12.1

User-authorised combined promotion on 3 November 2026.

- Simple Route Planner: import a completed Spansh Neutron or Fleet Carrier JSON/CSV file, save it in the route library and track arrivals. Next-system copying, progress and pause/resume stay prominent; extra planner modes and manual route forms are removed. Rename, export and progress corrections are tucked under Route actions.
- Full-width My Ship combat panel: live status, selected fire group, power distribution, hardpoints, fuel/cargo and grouped recorded ammunition. Hull is last reported; shield charge and firing consumption remain unavailable where the game does not report them.
- Combat cards can be rearranged and hidden without empty spaces. Their saved order is separate for each Commander and replay.
- Combat session totals and duration continue through normal travel. Starting an already running session preserves its awards; completed summaries remain in History.
- Improved isolated ship artwork, blue loadout schematics and a new Federal Corvette illustration, retaining the active hull identity.

[Route tracker](NAVIGATION-SIMPLE.md) · [Combat command panel](COMBAT-COMMAND.md) · [Card layout](COMBAT-LAYOUT.md) · [Sessions](COMBAT-SESSIONS.md) · [Artwork](COMBAT-VISUALS.md).

Production retains identity `com.frameshift.command`, its existing data/WebView directories and original updater trust/feed. Preview retains its separate identity and disabled production update installation. No Preview data is copied into production. Journals remain read-only. No installer or installed application is changed by automated acceptance; actual gameplay and physical monitor/audio acceptance remain manual.

## Production validation

TypeScript and the updater-signed Windows build passed, with **738 frontend tests, 151 Rust tests (one ignored benchmark), and 40 browser cases**. Packaged production checks passed for the simple route import/library/tracker, progress, restart, Commander/replay isolation, Combat artwork, full-width telemetry/recorded ammo, card rearrangement, sessions through travel, mining estimates and collector timers. Native outer size was explicitly set and verified at 1080×960, separately from eight embedded viewport sizes.

The actual v0.12.0 executable's synthetic data upgraded to v0.12.1 while retaining Commander records, inventory, ships, engineers, missions, goals, Explorer preferences, consent, layouts, updater preferences and journal rows/offsets. No installer or installed application was changed. The existing updater signature and trusted comment verified; a tampered installer was rejected. Source audit found no credentials or runtime databases.

[Validation](release-0.12.1-validation.json) · [Navigation](release-0.12.1-navigation-verification.json) · [Mining/Combat](release-0.12.1-operations-verification.json) · [Upgrade](release-0.12.1-upgrade-verification.json) · [Signature](release-0.12.1-signature-verification.json) · [Source audit](release-0.12.1-source-audit.json).
