# FrameShift Command 0.10.0

The user approved promoting the combined shared Preview to stable on 25 October 2026. This release includes Explorer, Exobiology Intelligence, Powerplay and dashboard material collection notices together, on top of stable 0.9.1. Development remains on `preview`; approved production source is `master`.

## Installation and data

Install the production **FrameShift Command_0.10.0_x64-setup.exe**, or use the existing in-app automatic update. This is the production identity `com.frameshift.command`, using the unchanged updater public key and public download endpoint. Preview remains isolated under `com.frameshift.command.preview`; Preview preferences and notes are not automatically copied into production. Production journals are read-only. On first launch, additive Explorer/Powerplay indices are created from existing imported journal records without replaying credits or material inventory.

Canonn biology reports are off until explicitly enabled in Settings or Explorer. Only the system name/address is sent; Commander names and journals are not uploaded. Existing provider consent is preserved.

## Included features and limits

- Explorer system/body analysis, routes, sampling, history, surface trackers and queued discovery notices.
- Twenty-one documented environmental species conditions, evidence filters, body analysis and an in-app recommended target. Unsupported species, regional/variant rules and missing inputs remain unknown.
- Separate base estimates and conditional first-logged bonus scenarios. First footfall and bonus eligibility are unverified; only journal sales are confirmed earnings.
- Powerplay personal journal pledge/rank/merits, local intelligence, targets, notes and bounded support analysis. No authorised galaxy-wide PP2 index or full cascade forecast is claimed.
- Material pickup storage notices on the dashboard.

Automatic notification triggering with Elite Dangerous actually in the foreground still requires live-game acceptance. Native automated validation covers app notices and synthetic overlay placement/lifecycle; it does not constitute a live-game test. Windows Authenticode signing is not configured; updater artifacts are cryptographically signed with the existing key.

## Validation

Shared Preview acceptance is recorded in `exobiology-intelligence-verification.json`, `exobiology-intelligence-native-verification.json`, `exobiology-existing-workflows-native.json`, `preview-integration-verification.json` and the module reports. Stable release checks passed: TypeScript, 421 frontend tests, 79 Rust tests, all 115 browser regressions, the production build and packaged native journal/notice/cache/restart acceptance. An isolated upgrade using the real 0.9.1 executable preserved balances, inventory, ships, layouts, goals, consent, journal offsets and journal bytes while backfilling Explorer and Powerplay. Signature and tamper-rejection checks passed. Validation and publication receipts are recorded separately under `release-0.10.0-*`.

## Rollback

Close FrameShift before manual install or rollback. Back up the production data directory shown in Diagnostics before downgrading. Retain that backup separately. The previous stable v0.9.1 installer remains available in the public releases repository; new Explorer/Powerplay workspace data may not be usable in older versions. Do not replace the production database with the isolated Preview database.
