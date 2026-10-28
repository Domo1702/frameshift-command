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
