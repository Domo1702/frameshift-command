# FrameShift Command 0.10.8

Promotes Explorer route community-coverage colours from the shared Preview to stable. Overview and Active Route use silver-grey destination names for matching EDSM records and soft copper-red names when a successful lookup returns no record, with subtle matching tints and accessible labels. The original journal discovery markers, route numbers, Copy and navigation remain intact.

## Behaviour and limits

Existing EDSM consent enables background batches of up to 50 destination names, request pacing, error backoff, Retry and six-hour SQLite caching. Checks never send journals, Commander identity or inventory. Replay blocks even cached native requests; stale, failed, pending, disabled and mismatched results remain neutral. Late results cannot repopulate a replaced route. No EDSM record is a potential opportunity, not proof of no prior visitors. Known records do not guarantee that every body was scanned, mapped or landed on. No whole-system discovery or first-footfall guarantee is inferred.

Existing Exobiology matching, Powerplay, material/mission/outfitting polish, rare goods, data, layouts and profiles are retained. Journals remain read-only. [Implementation](explorer-route-knowledge.md) · [Preview acceptance](route-knowledge-verification.json).

## Validation

The combined Preview passed TypeScript, 661 frontend tests, 95 Rust tests (one ignored) and 19 unique browser checks, including the final nine-test route suite. Eight packaged native checks covered the real Sol/synthetic-missing EDSM response, cache persistence after restart, consent withdrawal, replay and 1080×960/560×600 window geometry. Stable build/signature/native/updater receipts are appended during publication. Test journals and screenshots are synthetic; actual Elite Dangerous gameplay certification is not claimed.

## Install and rollback

Use Settings → Check for updates → Update now, or close FrameShift and run the [official installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.8). Enable Allow EDSM system lookups to use the route colours. Existing production identity, data, layouts and updater trust remain in place. Updater artifacts are cryptographically signed; Windows Authenticode signing is not configured. Preview remains isolated.

Before downgrading, export a private SQLite backup and retain the production data directory shown in Diagnostics. Close the app and reinstall v0.10.7 if needed. Preserve newer data backups and never substitute a Preview database.

The stable executable passed eight native checks, including consent/replay enforcement, real EDSM response handling, SQLite cache persistence after restart and both supported primary/minimum windows. Actual client dimensions were 1064×921 and 544×561. Synthetic journal bytes were unchanged. The existing signing key verified the installer and rejected a tampered copy. [Stable validation](release-0.10.8-validation.json) · [Native receipt](release-0.10.8-native-verification.json) · [Signature verification](release-0.10.8-signature-verification.json).

## Publication acceptance

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.8) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.10.8) from source commit `aa5804ebbee2f9617f7cbcf5533075b5e1790789`. Public/private installer, signature and manifest hashes match. Master and Preview were promoted together. The public README was updated at `e470407c24d9adcba0e0537843855a54ebdaf1bf`; the private README describes the same stable route colours and limits.

A real v0.10.2 stable executable detected v0.10.8, displayed the reviewed notes at portrait and landscape sizes, preserved update preferences, and downloaded/verified the signed installer. The v0.10.8 executable correctly reported no newer update. Installation was deliberately not executed. [Updater acceptance](release-0.10.8-updater-verification.json) · [Public artifacts](release-0.10.8-publication-verification.json) · [Private mirror](release-0.10.8-private-publication.json).
