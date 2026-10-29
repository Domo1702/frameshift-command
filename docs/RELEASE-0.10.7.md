# FrameShift Command 0.10.7

Promotes the shared Preview's Outfitting and Missions polish, uniform material cards, Guardian/Thargoid grouping, 142 rare commodities and stricter Exobiology requirements to stable. Source stays in the private repository; the public repository receives only stable downloads, signatures and the updater manifest.

## Behaviour and limits

Outfitting retains exact module matching, seller reports, Copy and source details. Missions retains search, history, rewards and the optional destination planner. All material categories use equal square cards with grade above artwork and separate alien-material rows. Rare goods use the existing consented market providers; unknown stock, allocations and unsupported origins are not invented. No new live-provider coverage audit is claimed.

Automatic Exobiology names require the audited environmental inputs. Missing nebula distance, composition, regional/star or required material evidence withholds species inference while preserving actual identifications, DSS genus evidence and sourced community reports. The 91-species audit retains 89 eligible species; Limaxus and Radicoida remain disabled. No nebula catalogue is added, so Electricae Radialem remains withheld automatically while distance is unknown. Eligibility does not guarantee presence. Foreground game-overlay acceptance remains manual.

## Validation

The combined Preview passed TypeScript, 655 frontend tests, five Rust market checks and 28 unique browser checks. The condition update additionally passed 92 Rust tests (one ignored), 15 browser checks and a 130-baseline required-input audit covering 89 species. Eight packaged Preview measurements checked four workspaces at 1080×960 and 560×600. Stable packaging, signature, native and updater receipts are added below during publication.

[Workspace details](workspace-polish.md) · [Workspace tests](workspace-polish-verification.json) · [Condition policy](exobiology-required-context.md) · [Condition audit](exobiology-required-context-verification.json).

## Install and rollback

Use Settings → Check for updates → Update now, or close FrameShift and run the [official installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.7). Existing production identity, data, layouts and updater trust remain in place. Updater artifacts are cryptographically signed; Windows Authenticode signing is not configured. Journals are read-only. Preview remains isolated.

Before downgrading, export a private SQLite backup and retain the production data directory shown in Diagnostics. Close the app and reinstall v0.10.6 if needed. Keep any newer database backup rather than replacing it with Preview data.

The stable package passed eight native workspace measurements across the primary 1080×960 and minimum 560×600 Windows sizes. Actual client dimensions were 1064×921 and 544×561. Synthetic journal import, real SQLite/IPC, all four workspace layouts, equal-square cards, 142 rare options, unchanged journal bytes and production updater availability passed. Signature verification and tampered-installer rejection passed. [Stable validation](release-0.10.7-validation.json) · [Native acceptance](release-0.10.7-native-verification.json) · [Signature verification](release-0.10.7-signature-verification.json).

## Publication acceptance

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.7) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.10.7) from source commit `bb2bab7cb3db68e2aa51bec81028df69ebed9401`. Both repositories contain matching installer/signature/manifest hashes. Master and Preview were promoted together. The public README was updated at `57721fb1449a1f11201c38c433d4f876fccbe9d5`; the private README describes the same stable features and limits.

A real v0.10.2 stable executable detected v0.10.7, displayed the reviewed notes at portrait and landscape sizes, preserved update preferences, and downloaded/verified the signed installer. The v0.10.7 executable correctly returned no newer update. Installation was deliberately not executed. [Updater acceptance](release-0.10.7-updater-verification.json) · [Public artifacts](release-0.10.7-publication-verification.json) · [Private mirror](release-0.10.7-private-publication.json).
