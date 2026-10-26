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
