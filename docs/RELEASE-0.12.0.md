# FrameShift Command v0.12.0

User-authorised combined promotion on 2 November 2026.

- Navigation workspace: saved carrier and neutron/galaxy ordered routes, journal-driven progress, copy-next controls, fuel budgets, optional announcements and an independent movable navigation HUD. Guidance never operates the game.
- Import completed Spansh Neutron and Fleet Carrier routes directly from JSON (recommended) or English CSV. Inspect the unsaved preview, then save and activate after review. Sparse neutron waypoints stay distinct from complete carrier jump lists. Direct online route calculation is not included.
- Live Mining sale estimates now match Frontier commodity symbols, exclude limpets and support dated historical, explicitly fetched and manual prices. Partial estimates remain labelled. Collector launches now provide a timed estimate with expiry, including the Mk II mining controller; early destruction is not observable.
- Guardian and Thargoid materials display clear owned counts. Valid journal-only materials missing from the catalogue also appear. Unverified grades, limits and free-space percentages stay unknown.

[Navigation usage](NAVIGATION.md) · [Spansh import](NAVIGATION-IMPORT.md) · [Mining estimates](MINING-ESTIMATES.md) · [Alien inventory](MATERIAL-INVENTORY.md). Historical Preview guides retain their original test-build details.

Production retains identity `com.frameshift.command`, existing database/WebView paths, provider consent and the original updater trust/feed. Preview keeps its separate test identity and disabled production update installation. No Preview database is copied into production; Elite journal files remain read-only.

[Official stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.0). Installation is not executed by validation. Actual gameplay, physical DPI/monitor and audible audio acceptance remain manual.

## Production validation

TypeScript and signed production build passed, together with **731 frontend tests, 157 Rust tests (two ignored), and 33 release browser cases**. Packaged production Navigation, Mining/Combat and materials acceptance passed with isolated synthetic journals, including Spansh imports, restart/guidance, price estimates/collector timers and alien quantities. Native outer size 1080×960 was verified separately from embedded viewport matrices.

The actual v0.11.1 executable's synthetic data upgraded to v0.12.0 while preserving Commander state, inventory, builds, engineers, missions, goals, Explorer preferences, consent, layouts, updater settings and journal rows/offsets. No installer or installed application was changed. The original signature and trusted comment verified; a tampered installer was rejected. Source audit found no credentials or runtime databases.

[Validation](release-0.12.0-validation.json) · [Navigation](release-0.12.0-navigation-verification.json) · [Mining/Combat](release-0.12.0-operations-verification.json) · [Materials](release-0.12.0-materials-verification.json) · [Upgrade](release-0.12.0-upgrade-verification.json) · [Signature](release-0.12.0-signature-verification.json) · [Source audit](release-0.12.0-source-audit.json).

## Publication acceptance — 2 November 2026

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.0) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.12.0) from tested source commit `6848c4b61fa23dfed70a72026610510ca9fd7a3d`. Private Master and Preview were fast-forwarded together, and the immutable `v0.12.0` source tag points to that commit. All three release assets have matching hashes in both repositories. Documentation receipts are committed afterward to both source branches. The public README is current at `f9cac4e0c4912f2a3eb917f4baa212c375d44e94`; the private README describes the same stable feature set.

The real v0.11.1 executable detected v0.12.0, displayed the reviewed notes at portrait/narrow/wide sizes, preserved updater preferences and downloaded/verified the signed installer. The current v0.12.0 executable reports no newer update. No installer or installed application was changed.

[Public artifacts](release-0.12.0-publication-verification.json) · [Private mirror](release-0.12.0-private-publication.json) · [Updater acceptance](release-0.12.0-updater-verification.json) · [Public README](release-0.12.0-public-readme.json).
