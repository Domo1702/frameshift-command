# FrameShift Command 0.6.1

## Power Allegiance correction

The Commander banner previously read squadron allegiance from a field absent in normal SquadronStartup journals. It now explicitly labels the row **Power Allegiance** and derives the pledged Power's superpower. Aisling Duval displays Empire even in a Federation system. Squadron and system information cannot override the pledge. Missing or unrecognised Powers remain Unknown; leaving a Power clears both pledge fields. Defection and join records update both fields together. Current Powers and historical Zachary Hudson journals are supported.

## Validation

- TypeScript and optimized production Windows build passed.
- All 331 frontend tests passed, including affiliation isolation and pledge transitions.
- Focused browser regression passed: live Power switching, leaving, unknown Powers and no label overlap/body overflow at wide, half-portrait and minimum viewport sizes.
- Packaged production app verified with isolated synthetic journals: Aisling Duval/Empire in a Federation system, journal-driven defection/leave/join changes, three native window sizes and persistence after restart. No actual Commander database or journal was modified.
- Updater signature verified against the existing production public key; modified installer bytes are rejected.
- Original bundled assets and reference images remain byte-for-byte unchanged.
- Rust application logic is unchanged from 0.6.0, whose 51 Rust tests, 50 browser regressions and nine-size native market checks passed. Those full suites were not all rerun for this display-only correction.

See [native verification](release-0.6.1-native-verification.json), [signature verification](release-0.6.1-signature-verification.json), [build receipt](release.json) and [native screenshots](screenshots/release-0.6.1/native). Publication and automatic update verification records are added after publishing.

## Install and rollback

Use the in-app production update or the public 0.6.1 installer. The preview uses its own identity and remains separate. This fix requires no journal reimport or database migration. To roll back, close the application and install the existing 0.6.0 release; preserve your database backup and do not replace production data with preview data.

The installer is signed for the application updater. Windows Authenticode signing is not configured. Installer lifecycle and live gameplay remain user acceptance checks.
