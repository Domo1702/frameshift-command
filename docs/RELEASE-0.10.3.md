# FrameShift Command 0.10.3

The user authorised this route UI correction and publication to private Master/Preview and public stable downloads on 28 October 2026.

## Changes

- Existing Eye / green Sparkles / question-mark discovery icons now appear for every system waypoint in the Explorer overview and Active Route planner. The tooltip identifies arrival-star evidence; no flag means unknown. A recorded planet target keeps that planet's flag. A known companion star or planet cannot supply an arrival-star flag.
- Route numbers 10, 11 and longer stay horizontal inside a wider, non-wrapping number column. Compact body labels also stay on one line.
- Route selection, Copy, scan/mapping state, values, profiles, replay and layout persistence retain their existing behavior. Marker labels sit outside the navigation button so its accessible name remains stable.

## Validation

[Release acceptance](release-0.10.3-validation.json) and [packaged native Explorer report](release-0.10.3-explorer-native.json). Source changes are confined to route discovery resolution, existing marker presentation, layout styles and regression coverage; Rust logic and the data format are unchanged.

## Install and rollback

Use Settings → Check for updates → Update now, or close FrameShift and run the signed-updater Windows x64 installer from the [public v0.10.3 release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.3). The existing production identity, updater key and feed remain unchanged. Windows Authenticode signing is not configured. Preview data remains separate.

For rollback, close the application, retain a private backup of its data directory from Diagnostics, and reinstall v0.10.2. Journals remain read-only. System discovery icons describe the arrival star only and do not establish first-discovery credits or first footfall for planets.

## Published acceptance

Passed: TypeScript, 513 frontend tests, 93 Rust tests (two intentional manual/live ignores), all 159 browser tests, the signed Windows build and 21 native Explorer workflows at eight window sizes. The native receipt verifies every system waypoint has its arrival-star marker and all rendered route numbers stay horizontal without table overflow.

Release source/tag: [9c306de](https://github.com/Domo1702/frameshift-command/commit/9c306de756d7e6fd7fc4913bfc3bd062917640a9). Private Master and Preview contain the same source; subsequent receipt commits do not change the release binary. Both [private](https://github.com/Domo1702/frameshift-command/releases/tag/v0.10.3) and [public](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.3) releases contain matching installer, signature and manifest.

The actual v0.10.2 updater detected and downloaded v0.10.3 with cryptographic signature verification. v0.10.3 reports itself up to date. Installation was deliberately not executed and the installed application was not replaced. [Updater acceptance](release-0.10.3-updater-verification.json), [public publication](release-0.10.3-public-publication.json), [private publication](release-0.10.3-private-publication.json) and [public README update](release-0.10.3-public-readme.json).

Installer SHA-256: `D0AB654DE529B4D480BCE9E3FFB6A701AD2300619E6ADA767F3BF6DFA75B4714` (50,689,121 bytes).
