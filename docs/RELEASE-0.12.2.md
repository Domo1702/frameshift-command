# FrameShift Command v0.12.2

User-authorised promotion on 4 November 2026.

- Compact 88-pixel material cards across Raw, Manufactured, Encoded, Guardian and Thargoid rows. Grade above the icon, material name and owned/maximum count stay visible; card progress bars are removed. Existing tabs, filters, family headings, favorites and details are retained.
- Correct material bundle overflow: when 199 of 200 slots are occupied, a three-unit pickup accepts one. Later crafting, trades and rewards use the corrected inventory.
- One-time retained-journal inventory repair corrects saved over-counts and subsequent consumption. Full journal snapshots remain authoritative; unverified special-material limits remain unknown. Other Commander state, layouts, consent and journal offsets are preserved.

[Material design and data handling](MATERIALS-COMPACT.md). Existing Navigation, Combat, Mining, Explorer, Exobiology, Engineering, Powerplay, Fleet Carrier and voice features remain included.

Production retains identity `com.frameshift.command`, its existing database/WebView directories and original updater trust/feed. Preview keeps its isolated identity and data. No Preview data is copied into production. Journals remain read-only. Automated acceptance does not execute an installer or modify the installed application; actual gameplay and physical monitor/audio acceptance remain manual.

## Production validation

TypeScript and the updater-signed Windows build passed. The unchanged Materials feature code retains its passing **738 frontend tests, 153 Rust tests (one ignored benchmark), and 17 browser cases**. Packaged production acceptance reran the real v0.12.1 overflow case and verified repair before later consumption, compact sizing across all categories, details, profile separation, restart and read-only journals. Native outer size was explicitly verified at 1080×960; embedded viewport sizes ranged from 544×561 to 1920×1080.

The actual v0.12.1 executable's synthetic data upgraded to v0.12.2 while preserving Commander records, stock counts, ships, engineers, missions, goals, consent, layouts, updater preferences and journal rows/offsets. Material evidence retrieval times refresh during the one-time replay; original observation/source evidence remains. No installer or installed application was changed. Original-key signature and trusted comment verified; a tampered installer was rejected. Source audit found no credentials or runtime databases.

[Validation](release-0.12.2-validation.json) · [Materials](release-0.12.2-materials-verification.json) · [Upgrade](release-0.12.2-upgrade-verification.json) · [Signature](release-0.12.2-signature-verification.json) · [Source audit](release-0.12.2-source-audit.json).

## Publication acceptance — 4 November 2026

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.2) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.12.2) from tested source commit `07115f955cdb168671b91f6e288c59567dea2259`. Master and Preview were fast-forwarded together; the immutable `v0.12.2` source tag points to that commit. All three release assets have matching hashes in both repositories. Publication receipts are committed afterward to both source branches. The public README is current at `b96a207349a80cf72b40dcce910ae53d7d3efba2`; the private README describes the same stable feature set.

The real v0.12.1 executable detected v0.12.2, displayed release notes at portrait/narrow/wide sizes, preserved updater preferences and downloaded/verified the signed installer. Current v0.12.2 reports no newer update. No installer or installed application was changed by these checks.

[Public artifacts](release-0.12.2-publication-verification.json) · [Private mirror](release-0.12.2-private-publication.json) · [Updater acceptance](release-0.12.2-updater-verification.json) · [Public README](release-0.12.2-public-readme.json).
