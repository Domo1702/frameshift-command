# FrameShift Command 0.10.2

The user authorised publishing the combined Preview changes to the private source branches and public distribution repository on 28 October 2026. This release promotes the approved Preview 14 feature set to production, retaining the production application identity, updater key and endpoint.

## Changes

- Balanced, compact Explorer overview with independent list scrolling, full-width grouped Findings and collapsible bodies.
- Exobiology species/context coverage, local signal evidence, alternatives, tentative classifications and DSS narrowing.
- Unsold base estimates for Cartographics and completed-organic base/conditional first-bonus totals.
- Journal-backed prior-discovery markers for planets and route targets, with explicit unknown states and target-specific scan status.
- Reduced state copying/serialization, incremental live transport and bounded renderer recovery.
- Separate dashboard discovery panels, one current-system Exobiology possibility notice, smaller popup windows and pledged-power portraits.

No remote providers are enabled without consent, no predictions are added to collected credits, and journals remain read-only. Earlier Preview reports document their own binaries; the release-specific receipts record production validation.

## Installation and rollback

Use Settings → Check for updates / Update now, or close FrameShift and run the v0.10.2 Windows x64 installer. The existing production identity/data remain in place. Preview stays isolated and its database is not copied into production. Updater artifacts use the existing cryptographic signing key; Windows Authenticode signing is not configured.

Before a downgrade, close FrameShift and retain a private backup of the production data directory shown in Diagnostics. Reinstall v0.10.1 using that same production identity. Do not replace production data with a Preview database.

## Limits

Cartographic figures remain conservative base estimates. Exobiology first-logged bonus totals are conditional scenarios. Missing observations, regional boundaries, unavailable variant conditions and sale timing can change actual earnings. The optional game overlay remains experimental; actual-game foreground/fullscreen and physical multi-monitor acceptance remain manual. App-only is the default.

[Release notes](release-notes-0.10.2.txt) · [Build/test receipt](release-0.10.2-validation.json) · [Official downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.2).

## Validation and publication

Passed: TypeScript, 512 frontend tests, 93 Rust tests (two deliberately ignored manual/live checks), 154 browser checks, the production Windows build, 21 native Explorer workflows across eight window sizes, and ten native notification workflows. Synthetic FSS/DSS appends reached Findings in 187 ms; this does not establish a latency guarantee for every saved profile.

The isolated v0.10.1 → v0.10.2 executable upgrade preserved inventory, ships, balances, workspace preferences, layouts, consent and journal offsets. Updater signature verification and tampered-installer rejection passed. The real old-version updater detected and downloaded the public v0.10.2 artifact with signature verification; installation was deliberately not executed. The current version reports itself up to date.

- Release source/tag: [7af16ee](https://github.com/Domo1702/frameshift-command/commit/7af16ee1eabffdb4b06742a8875726f5892e0753). Both private source branches were fast-forwarded to this source; later documentation receipts do not change the binary.
- [Private release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.10.2) and [public release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.2) contain matching installer, detached signature and manifest.
- Installer: 50,682,643 bytes; SHA-256: `680306154CCFF98D7E9E0D020F3391BD5C896409E8FFEA32E14EF3A53EA2042B`.
- [Public publication](release-0.10.2-public-publication.json), [private publication](release-0.10.2-private-publication.json), [public README update](release-0.10.2-public-readme.json), [updater acceptance](release-0.10.2-updater-verification.json) and [source audit](release-0.10.2-source-audit.json).

The public repository receives no application source, signing keys, credentials or journal data. The installed application on this PC was not replaced by automated validation.
