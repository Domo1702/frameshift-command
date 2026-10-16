# FrameShift Command 0.8.0

The user approved stable publication to both repositories and updating private master after accepting the local preview. This release promotes Ships & Builds Studio, the compact Mining Operations console and the current-ship freshness correction from the private development branch. The earlier preview reports remain historical acceptance records.

## Changes

- My Fleet, Stored Modules, Build Planner and Saved Builds share the new compact Ships Studio workspace. Recorded fleet information remains separate from draft fittings. Module Configuration applies edits transactionally, with compatible modules, supported engineering, material budgets and existing engineer/material handoffs.
- Saved builds support a grouped library, supported exports and side-by-side comparison. Drafts and selected views persist per Commander and live/demo context. Saved-build mutations enforce ownership without modifying journal ship records.
- Mining Operations presents reported sites and prospects with bounded searches, evidence labels, compact details and cargo-aware Commodities Sell handoffs. Surface engineering materials remain in Materials. Unsupported Rhino prospect searches stay explicitly unavailable.
- Utility-module engineering no longer hides unrelated shield, DPS or capacity readings. Readings affected by a change remain conservatively stale until refreshed; existing history is repaired without replaying inventory changes.

See the detailed [Ships Studio guide](SHIPS-STUDIO.md), [preservation audit](SHIPS-STUDIO-AUDIT.md) and [Mining console guide](MINING-COMPACT-CONSOLE.md).

## Validation

- Production TypeScript and optimized frontend build passed.
- All 344 frontend tests across 46 files passed on the release candidate.
- All 54 Rust backend tests passed.
- All 64 browser regressions passed, including Ships Studio, journal ship switching, replay/profile isolation, mining handoffs, model imports, responsiveness and existing dashboard functionality.
- The installer uses the existing production identity, update feed and signing key. Signature verification and modified-installer rejection passed. See [build receipt](release.json) and [signature verification](release-0.8.0-signature-verification.json).

Packaged production Windows acceptance passed: five recorded ships, twelve stored modules, transactional engineering, saved builds/comparison, confirmed deletion and draft/build persistence after restart. Eight native window sizes passed without page overflow, including 1080×960 and the supported minimum. The application reports version 0.8.0, production identity and updater enabled. See [native verification](release-0.8.0-native-verification.json) and [screenshots](screenshots/release-0.8.0/native). Native checks use synthetic journals and isolated SQLite/WebView storage; no real Commander database or journal is used.

Both stable releases and all three asset checksums in each repository were verified. The source remains private, and the anonymous production update feed serves 0.8.0. A packaged v0.6.1 application automatically detected 0.8.0, displayed its release notes, retained its update preferences after restart and downloaded the installer with a valid signature. Installation was not executed. The packaged v0.8.0 application correctly reports up to date. See [private publication](release-0.8.0-private-publication.json), [public publication](release-0.8.0-public-publication.json), [native updater verification](release-0.8.0-updater-verification.json) and [source/asset audit](release-0.8.0-source-audit.json). Publication receipts record master before the user-approved fast-forward; master is updated after these checks.

## Installation and rollback

Use the production in-app updater or the Windows x64 installer from the public v0.8.0 release. Close FrameShift Command before running the installer manually. Production keeps its existing application identity and data directory; the earlier Ships and Mining previews remain separate.

Before downgrading, close the app and retain a backup of its production data directory. Reinstall the previous public v0.6.1 release if needed. New Studio draft metadata may not be displayed by that older version; keep the backup and do not replace production data with preview data. Existing journal files are only read by the app.

## Known limitations

Existing calculation boundaries remain: unsupported effects and missing observations are shown explicitly rather than presented as live values. Stored-module reuse copies a catalog base fitting into a plan; it does not perform an in-game transfer. FrameShift JSON and SLEF are the supported exchange formats. Rhino prospect indexing remains unavailable pending a suitable verified source. Community coverage can be incomplete or stale.

Updater artifacts are cryptographically signed. Windows Authenticode signing is not configured. The packaged executable is tested directly; installer execution and live gameplay acceptance remain user checks.
