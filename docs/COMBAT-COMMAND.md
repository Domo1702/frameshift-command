# Full-width Combat ship command panel

Combined Preview **0.12.1-preview.4**, on `preview`. Implements the [approved visual proposal](design/combat-command-approved.png) using actual ship/loadout observations and the existing 49-hull art library. Stable Master and public v0.12.0 remain unchanged. The combined Explorer, Exobiology, Powerplay, Navigation, Mining, voice and session features are retained.

My Ship spans the top of **Combat Operations → Live Combat**. Its upper section contains the hull image and ship name, hull/shield/hardpoint/fire-group readings, vertical power-allocation meters, and fuel/cargo readings. The status strip shows flight assist, silent running, mass lock and overheating. Recorded ammunition sits in the same panel below. The toolbar combines session and arrangement controls to preserve vertical space.

The five cards below remain movable with the existing drag/arrow controls. Their saved relative order, hidden-card compaction, Commander-specific preferences and separate replay arrangement are preserved. My Ship stays first and full-width; the temporary combat warning sits below it. No preference schema migration is needed.

## Data meaning

| Reading | Meaning |
| --- | --- |
| Selected fire group, deployed hardpoints, SYS/ENG/WEP allocation, fuel/cargo and status chips | Available only from fresh, matching own-ship Status observations while connected. Stale, mismatched, fighter/SRV/on-foot and disconnected states show unavailable rather than live values. Pips describe allocation, not capacitor charge. |
| Hull percentage | Last valid recorded own-ship health, with a Last reported badge and observation time. It is not a continuous live hull meter. |
| Shields | Up/down state. A newer shield event can supersede the Status snapshot and is labelled Last reported. A fresh Status snapshot wins equal timestamps. Charge percentage remains unavailable. |
| Clip / reserve | Counts recorded in the selected ship's loadout. No ammunition is consumed or inferred from firing. Missing quantities remain unknown; zero stays zero. Identical weapons group only when engineering, enabled state and both counts match. |
| Energy / fuel-fed weapons | Recognised energy weapons show No ammunition; Plasma Slug weapons show Fuel-fed. Unsupported weapons retain unknown counts rather than assuming full magazines. |
| Base damage | Catalogue damage category, explicitly excluding engineering conversions. It does not identify the currently firing weapon, trigger assignment or synthesis grade. |

These limits follow [Frontier's Player Journal manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf), especially Loadout, HullDamage, ShieldState and Status File. Module names, capacities and artwork follow the selected ship. Utilities and the detailed fitted-module list remain in Weapon & Utility Loadout. No new watcher, OCR, game-input action, provider request or journal write is introduced.

## Validation and delivery

TypeScript, **738 frontend tests** and **19 browser cases** passed, with a focused responsive recheck after final styling. Coverage includes all supported window sizes, first/full-width placement, accurate grouping, zero/unknown/energy/fuel ammo states, real flag changes, disconnection, ship switching, prior session fixes, saved arrangements and narrow-window overflow. Windows packaged acceptance is recorded in [the native report](combat-command-native.json), using synthetic journals and isolated data only. Physical monitor/DPI and extended gameplay acceptance remain manual; installer execution is not part of the automated checks.

Close Preview, then install `.tools/preview/delivery/FrameShift Command Preview_0.12.1-preview.4_x64-setup.exe`. It upgrades the existing combined Preview identity without production updater installation. Roll back by closing Preview and reinstalling the previous saved Preview installer. No database format change is required.

![Actual primary half-screen layout](screenshots/combat-command/command-1064x921.png)

![Actual narrow layout](screenshots/combat-command/command-544x561.png)
