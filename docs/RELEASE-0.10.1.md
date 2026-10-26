# FrameShift Command 0.10.1

The user authorised publishing the combined pending Preview changes to private master/preview and the public stable downloads repository on 26 October 2026. Source remains private.

## Changes

- Unified HGE, mining, Exobiology and Powerplay discovery notifications with shared delivery settings, persistent history and optional game overlay.
- Smaller detailed coloured dashboard cards show all retained findings from the current system visit in a scrollable area. Jumping hides older visits; returning does not revive them.
- Mining findings are grouped into one notification per planet/body, with its rings, commodities, counts and source evidence. Later findings update that card without another popup.
- Exobiology notices are green. Routine Powerplay merit, exploration route-update and destination-arrival notices are silent; discovery and supported potential-world alerts remain.
- Optional consented Powerplay 2.0 EliteHub Vault Intelligence reports, with explicit coverage and evidence limits.

Existing Commander data, journal tracking, settings and preview isolation are preserved. Journals remain read-only. Game overlay remains experimental; actual game foreground/fullscreen and physical multi-monitor acceptance remain manual. App-only delivery is the default.

## Installation and rollback

Use Settings → Check for updates / Update now, or close FrameShift and run the v0.10.1 Windows x64 installer. Production identity, updater public key and endpoint remain unchanged. Updater artifacts are cryptographically signed; Windows Authenticode signing is not configured. Preview stays isolated under com.frameshift.command.preview and its data is not copied into production.

To roll back, close the app and retain a backup of the production data directory shown in Diagnostics before reinstalling v0.10.0. Do not substitute a Preview database for production data.

## Validation

Passed: TypeScript, 464 frontend tests, 80 Rust tests, 135 browser checks and the signed production Windows build. Packaged notifications verified all categories, one mining popup per body with silent later-ring updates, current-visit clearing, replay suppression and restart. An isolated real v0.10.0-to-v0.10.1 executable upgrade preserved balances, materials, ships, layouts, goals, consent and journal offsets. Updater signature and tamper-rejection checks passed. Validation and publication receipts are recorded under release-0.10.1-*. Earlier Preview receipts describe their own binaries. Actual-game foreground overlay acceptance remains manual; no gameplay certification is claimed.

## Publication and automatic updates

Stable v0.10.1 is published in the private source repository and the public downloads repository. Each has exactly the verified installer, detached updater signature and latest.json. Release source tag: 93deee15a745e03eff5759ddc37210c9f17d8578. Master and Preview include this approved source, followed by documentation-only publication receipts.

The real v0.10.0 executable detects v0.10.1 through the public feed and downloads it through native signature verification. Reminder dismissal, manual/automatic checks and saved opt-out passed. The new v0.10.1 executable reports itself up to date. Tests used isolated synthetic data and did not execute installation or modify game journals.

[Official installer](https://github.com/Domo1702/frameshift-command-releases/releases/download/v0.10.1/FrameShift.Command_0.10.1_x64-setup.exe) · [Public release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.1) · [Private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.10.1).

Installer SHA-256: 3BCEF9C431B454DC5627391079B0E7E005069C130881AC6A7E306015C32E0E6D. No source, databases, journals or credentials were uploaded publicly.
