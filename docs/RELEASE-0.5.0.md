# FrameShift Command 0.5.0

Stable Windows x64 release of the approved console dashboard and centred system notices. Source is on [codex/release-0.5.0](https://github.com/Domo1702/frameshift-command/tree/codex/release-0.5.0). Publication does not merge master.

- [Public installer and update artifacts](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.5.0)
- [Private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.5.0)
- [User-facing release notes](release-notes-0.5.0.txt)
- [Installer and executable checksums](release.json)

## Changes

The dashboard follows the approved three panel references: Commander/Ship, Current System and Station, with AI Search below. Commander identity, credits, actual hull, available ship readings and station services follow journal evidence. Unsupported values remain unknown; hull percentages do not masquerade as hit points. Station artwork follows orbital/surface location types, and community service subtypes require matching evidence.

Thirty new bundled backgrounds and an illustrated generic Commander portrait work offline. Existing ship artwork, fallback images, station/system references and icons are preserved. Background rotation follows system arrivals and explicit refresh actions; ordinary data refreshes do not rotate the artwork.

Discovery notices appear in the centre for three seconds, then remain in System notifications below AI. They survive page changes and same-system refreshes, and clear on the next system/profile change or replay. History is scoped to the current session. Predictions and recorded HGE/mining observations keep separate evidence labels; retained records warn that signals may expire.

Existing Materials inventory, Surface Tracker, Engineering Planner, ship builds, nearby searches, provider consent, updater and replay isolation remain available through navigation. Console layout migration archives previous layouts and preserves specialist preferences. See [console design](DASHBOARD-CONSOLE.md), [panel details](DASHBOARD-PANEL-REFERENCE.md) and [notification lifecycle](NOTIFICATION-HISTORY.md) for implementation history.

## Validation

- TypeScript and optimized frontend build passed.
- All 313 frontend tests, 43 Rust tests and 43 browser tests passed.
- Packaged production Windows app passed nine native window sizes, including primary 1080 × 960 (actual client 1064 × 921), full portrait, landscape and minimum client 560 × 600. No unintended horizontal overflow or clipped controls was detected; vertical scrolling remains available.
- Native tests verified live appended journal records, credit changes, actual hull switching, station/taxi/on-foot transitions, two Commander profiles, alert evidence and the three-second popup/history lifecycle, restart persistence and replay isolation. Only synthetic journals and isolated app storage were used; journals remained unchanged. [Native console report](release-0.5.0-console-verification.json).
- Packaged Materials inventory and independent Surface Tracker regression checks passed at eight native sizes, including live Status.json telemetry, restart persistence and replay/profile isolation. [Materials report](release-0.5.0-materials-verification.json).
- The updater signature verified independently against the existing production public key; a modified installer was rejected. [Signature report](release-0.5.0-signature-verification.json).
- All 257 original public assets and 186 original reference images remained byte-for-byte unchanged. Test-generated replacements were preserved recoverably outside the release tree.

Both stable releases are published with exactly three allowlisted assets each: installer, signature and manifest. GitHub asset sizes and SHA-256 hashes match the local artifacts. The private source tag points to 70df8bcc825ecf6498e509dd4927abc540d000b2; master remains 5d66fd41227f5a891a32fca4990f2416e09df7a3. Anonymous source access returns 404 and the public update feed returns 0.5.0.

The previous production 0.4.0 executable detected 0.5.0, showed the exact release notes, preserved update preferences and completed a real signature-verified download without installing. The new 0.5.0 executable correctly reported up to date. See [updater evidence](release-0.5.0-updates-verification.json), [private publication receipt](release-0.5.0-private-publication.json) and [public publication receipt](release-0.5.0-public-publication.json).

## Actual Windows screenshots

- [Primary 1080 × 960 window](screenshots/release-0.5.0/console/window-1080x960.png)
- [1920 × 1080 window](screenshots/release-0.5.0/console/window-1920x1080.png)
- [1600 × 900 window](screenshots/release-0.5.0/console/window-1600x900.png)
- [1366 × 768 window](screenshots/release-0.5.0/console/window-1366x768.png)
- [Full portrait client](screenshots/release-0.5.0/console/client-1080x1920.png)
- [900 × 900 client](screenshots/release-0.5.0/console/client-900x900.png)
- [760 × 1000 client](screenshots/release-0.5.0/console/client-760x1000.png)
- [Minimum-size client](screenshots/release-0.5.0/console/client-576x639.png)
- [Confirmed HGE popup](screenshots/release-0.5.0/console/hge-confirmed.png)
- [Notices retained below AI](screenshots/release-0.5.0/console/below-ai-history.png)

The client screenshot filenames identify the requested outer window sizes; the JSON report records actual viewport dimensions.

## Installation and rollback

Use Settings → Check for updates, or close FrameShift Command and run the public x64 installer. Production retains identity com.frameshift.command, data paths, updater endpoint and signing public key. The separately installed Console Preview retains its own identity and storage; it is not overwritten.

For an exact rollback point, close the application and preserve its complete production app-data directory and WebView storage before upgrading. Diagnostics identifies the database path. To return to 0.4.0, close the app and run the [previous installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.4.0). Retain the current data and journal files; older UI versions may ignore newer preferences. Restore the preserved complete app-data snapshot while the app is closed if an exact pre-upgrade state is required. Disable automatic checks if remaining on the older release.

## Known limitations

Artwork is illustrative; the portrait is not a retrieved player avatar and the orbital diagram is a schematic. Telemetry, services and survey counts depend on available journal/provider evidence. Ringed-body and station observations are not an invented complete census. Conditions and signals may change. Native tests use synthetic data; physical monitor/DPI combinations benefit from user testing. The dashboard requires vertical scrolling in short windows. Build output retains the existing large-chunk advisory. Windows Authenticode signing is not configured; update packages are cryptographically signed with the existing production key.
