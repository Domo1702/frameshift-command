# FrameShift Command v0.11.1

User-authorised promotion of Live Mining and Combat Operations on 2 November 2026. Existing Mining searches, Explorer, Exobiology, Powerplay, carrier tools and voice profiles are retained.

[Read the cockpit guide and evidence limits](operations-preview.md) · [Source-to-UI map](operations-data-map.md) · [Preview acceptance](operations-preview-verification.json). Historical Preview-only delivery notes describe the original testing stage.

Production preserves identity `com.frameshift.command`, existing data/WebView paths and the original signed updater trust/feed. Preview retains its isolated identity and disabled production updater. No Preview database is copied to production, and journal files remain read-only.

Update in Settings or use the [official Windows installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.1). No installer is executed during validation. Before downgrading, export a private SQLite backup and preserve the production data and WebView settings. Never overwrite production with Preview data.

Validation/publication receipts are recorded below after verification. Gameplay, physical monitor/DPI combinations and audible GoXLR output remain manual acceptance checks.

## Production validation

Signed Windows build and TypeScript passed; **691 frontend tests, 141 production-native tests (two ignored), and 18 release browser checks** passed. The earlier implementation validated all 224 distinct browser cases across its full run and focused rechecks. Packaged production acceptance verified both cockpits, journal/Status updates, reset and retention, target stages/loss, warning expiry, Commander/replay isolation and restart. Source privacy and the unchanged production identity/updater trust were audited. The original updater key verified the installer and trusted comment, and rejected a tampered copy.

The real v0.11.0-to-v0.11.1 executable upgrade retained balances, inventory, ships, engineers, missions, Explorer workspace, goals, provider consent, layouts, updater preferences and journal rows/offsets. No installer or installed application was changed during validation. Native outer-window and embedded viewport measurements are recorded separately; physical multi-monitor/DPI and actual-game/audio acceptance remain manual.

[Validation](release-0.11.1-validation.json) · [Native acceptance](release-0.11.1-native-verification.json) · [Upgrade](release-0.11.1-upgrade-verification.json) · [Signature](release-0.11.1-signature-verification.json) · [Source audit](release-0.11.1-source-audit.json). Stable captures: [Mining](screenshots/release-0.11.1/native-mining-1080x960.png), [Combat](screenshots/release-0.11.1/native-combat-1080x960.png).

## Publication acceptance — 2 November 2026

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.1) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.11.1) from tested source commit `fda0f8efe8634ebcaf6c9a73dcaacb4a901faa25`. Private Master and Preview were fast-forwarded together, and the immutable `v0.11.1` source tag points to that commit. All three release assets have matching hashes in both repositories. Documentation receipts are committed afterward to both source branches. The public README is current at `2aefbb4e7555720445dd9724ef27ef405e30f473`; the private README describes the same stable feature set.

The real v0.11.0 executable detected v0.11.1, displayed the reviewed notes at portrait/narrow/wide sizes, preserved updater preferences and downloaded/verified the signed installer. The current v0.11.1 executable reports no newer update. No installer or installed application was changed.

[Public artifacts](release-0.11.1-publication-verification.json) · [Private mirror](release-0.11.1-private-publication.json) · [Updater acceptance](release-0.11.1-updater-verification.json) · [Public README](release-0.11.1-public-readme.json).
