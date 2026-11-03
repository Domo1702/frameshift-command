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

## Publication acceptance — 3 November 2026

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.1) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.12.1) from tested source commit `e63711968d16e3d5cda31738fe00cdd57eafe70e`. Master and Preview were fast-forwarded together; the immutable `v0.12.1` source tag points to that commit. All three release assets have matching hashes in both repositories. Publication receipts are committed afterward to both source branches. The public README is current at `995cbee0a04b91f05fdd4534e9dec31b3daf0b65`; the private README describes the same stable feature set.

The real v0.12.0 executable detected v0.12.1, displayed release notes at portrait/narrow/wide sizes, preserved updater preferences and downloaded/verified the signed installer. Current v0.12.1 reports no newer update. No installer or installed application was changed by these checks.

[Public artifacts](release-0.12.1-publication-verification.json) · [Private mirror](release-0.12.1-private-publication.json) · [Updater acceptance](release-0.12.1-updater-verification.json) · [Public README](release-0.12.1-public-readme.json).
