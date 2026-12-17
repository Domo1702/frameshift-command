# Current ship readings after engineering

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


The journal and cached current-ship pointer were correct. A utility-module EngineerCraft event marked the entire loadout changed, causing the dashboard to suppress unrelated cargo, fuel, shield and fitted-module information.

The projection now records which calculations a craft invalidates, after matching its module and slot to the fitted loadout. Every craft conservatively invalidates live jump-range calculation because mass may change. Weapon crafts also invalidate DPS; shield-module crafts invalidate shield capacity. Unmatched crafts and general module changes retain the conservative full-loadout fallback. ModuleSwap now invalidates cached calculations as well. Fresh Loadout records clear all invalidations.

The dashboard shares these freshness rules between ship calculations and Commander details. The previously recorded maximum jump range remains explicitly labelled as the last journal maximum; it is not recalculated with outdated mass. Engineering does not change fitted module identities, cargo capacity or fuel capacity.

A one-time startup upgrade reconstructs freshness metadata from retained journal events, matching the existing module snapshot and loadout timestamp before repair. It changes no current-ship pointer, credit balance, inventory, live Status record, layout, goals or journal checkpoint. The upgrade is idempotent. Journal files are read only.

## Validation

- TypeScript validation and optimized preview build passed.
- All 337 frontend tests across 45 files passed.
- All 53 Rust tests passed, including scoped invalidation and cache-repair isolation/idempotence.
- Both focused Edge dashboard tests passed: live ship readings/switching and Commander power allegiance.
- Packaged Windows synthetic-journal checks passed: live utility craft, restart with a deliberately old cache, shield craft, fresh-loadout recovery and ship switching. See [native receipt](ship-readings-native-verification.json).
- Read-only calculation against the reported loadout confirmed that the repaired scope exposes cargo, fuel, fitted modules and non-null shield capacity.
- All 257 original public assets and 186 reference images remain byte-for-byte unchanged.

## Local delivery

Version: **0.7.0-preview.2**. Dedicated identity: `com.frameshift.command.mining-preview`; production updater installation remains disabled.

Installer: `.tools/mining-preview/FrameShift Command Mining Preview_0.7.0-preview.2_x64-setup.exe`

Size: 48,972,081 bytes. SHA-256: `00173B950B26D47825124D9245E7BA3D3B4DCB5F88F7ACCE215DD49ED0299F2C`.

Executable tested directly: `.tools/mining-preview/FrameShift-Command-Mining-Preview-2.exe`.

Close Mining Preview and run the new installer to update that preview. Its existing preview database is repaired automatically at next startup; no manual reimport is required. Production 0.6.1 and its data directory remain separate. The installer was built but not executed; installation and live gameplay acceptance remain user checks. No Authenticode signing is configured.

Source stays on the local `codex/mining-compact-console` branch. Nothing is merged, released or published. The Mining Console acceptance gate remains in force.
