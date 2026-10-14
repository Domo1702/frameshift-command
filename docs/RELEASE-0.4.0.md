# FrameShift Command 0.4.0

Stable Windows x64 release of the approved Materials inventory, Surface Tracker and individual manufactured-material artwork. Source is on [codex/release-0.4.0](https://github.com/Domo1702/frameshift-command/tree/codex/release-0.4.0). Publication does not merge `master`.

- [Public installer and updater artifacts](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.4.0)
- [Private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.4.0)
- [User-facing release notes](release-notes-0.4.0.txt)
- [Exact installer/executable hashes](release.json)

## Included changes

Materials now use Raw, Manufactured and Encoded inventories with real trader families, grade filters, search, owned/missing filters, watchlists and an integrated trade planner. Details show stock, engineering requirements, acquisition evidence and dated resource reports. Personal locations and clipboard actions are supported without presenting uncertain reports as guaranteed drops.

The independent Surface Tracker uses live journal and Status.json observations for matching system/body navigation. It supports bearing, distance when a real planetary radius is available, compact mode, always-on-top, saved placement and opt-in restoration. Replay targets remain isolated from live targets; game journals are read without modification.

Bundled offline artwork is shared by inventory tiles, details, dashboard and tracker. Fifty standard manufactured materials have individual industrial illustrations; special Guardian and Thargoid materials retain appropriate shared artwork. See [artwork documentation](MATERIAL-ARTWORK.md) and [feature documentation](MATERIALS-SURFACE-TRACKER.md).

## Validation

- TypeScript and production frontend build passed.
- 296 frontend tests, 39 Rust tests and all 38 browser tests passed.
- Packaged production application passed native Windows Materials, modal, independent tracker, telemetry recovery, persistence and replay/profile isolation checks using synthetic data.
- Eight native window sizes passed, including primary 1080 × 960 (actual client 1064 × 921) and minimum client 560 × 600. See [native evidence](release-0.4.0-materials-verification.json).
- Production updater signature verified independently against the configured public key; tampering was rejected. No signing keys are included in source or downloads.
- Both stable releases are published. Exactly three allowlisted assets per repository (installer, updater signature and manifest) were verified against GitHub checksums. The source tag points to `101f0d661f11a837f8afb29519fc4e1d0d110d44`; `master` remains `5d66fd41227f5a891a32fca4990f2416e09df7a3`.
- The previous production 0.3.2 executable detected the live update, displayed the exact notes, retained update preferences and completed a real signature-verified download. Installation was not executed during testing. The new 0.4.0 executable correctly reported up to date. See [native updater evidence](app-updates-verification.json).
- [Public publication receipt](release-0.4.0-public-publication.json) and [private publication receipt](release-0.4.0-private-publication.json) include artifact hashes and destinations. Anonymous access to the source repository returned 404; the public feed returned 0.4.0 without authentication.

## Screenshots

- [Materials at 1080 × 960](screenshots/release-0.4.0/materials/inventory-1080x960.png)
- [Materials at 1600 × 900](screenshots/release-0.4.0/materials/inventory-1600x900.png)
- [Manufactured inventory](screenshots/release-0.4.0/materials/manufactured-startup.png)
- [Live Surface Tracker](screenshots/release-0.4.0/materials/tracker-live.png)
- [Compact Surface Tracker](screenshots/release-0.4.0/materials/tracker-compact.png)

## Install and rollback

Existing production installations can use the in-app update notice or run the public Windows x64 installer. Close the application before manual installation. The production identity `com.frameshift.command`, existing database/settings paths and updater public key are retained. The separately installed Materials Preview keeps its separate identity and data; it is not upgraded by this installer.

Before first use, a backup of the production app data directory is advisable if you want an exact rollback point. To roll back, close the app and manually install the [previous v0.3.2 installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.3.2). Do not delete the production database. Older versions do not display the new Materials/Surface Tracker preferences. Pause automatic update checks if remaining on the previous version.

## Known limitations

Resource-location coverage is curated and incomplete. Historical or external reports retain their dates and confidence; locations and drops need in-game verification. Unknown special-material capacities remain unknown. Planetary distance requires real radius telemetry. Artwork is illustrative. Physical multi-monitor/DPI arrangements still benefit from user acceptance testing. Windows Authenticode signing is not configured; updater packages are cryptographically signed with the existing production key.
