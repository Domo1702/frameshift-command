# FrameShift Command 0.3.2 local build

Corrects the journal-to-Coriolis ship identity mapping across all 47 supported hulls. The 48th shipyard entry, Lynx Highliner, remains recognised by name but has no bundled hull statistics. Shared identities now drive Commander shield readings, fleet hull drafts and SLEF import/export; older FrameShift armour identifiers remain importable.

Also corrects shield capacity for resistance-engineered generators with Fast Charge and other known experiments that do not alter capacity. Strength-changing or unknown experiments still require actual journal modifiers.

## Verification

- TypeScript and production frontend/Windows NSIS builds passed.
- 281 frontend tests and seven relevant Edge browser tests passed.
- The packaged production application switched through all 48 shipyard identifiers using synthetic Loadout events and the native journal watcher. All 47 supported hulls displayed shield capacity; Lynx remained explicitly unavailable.
- Synthetic Kestrel resistance engineering plus Fast Charge displayed the expected capacity. Native restart retained that loadout, and the app did not modify the synthetic journal.
- The primary 1080 x 960 native window had no horizontal page overflow.
- The installer signature was verified against the existing production updater public key; modified installer bytes were rejected. Windows Authenticode signing is not configured.

See [native verification](build-0.3.2-native-verification.json) and [artifact metadata](build-0.3.2.json). Screenshots contain synthetic QA data only.

## Local delivery

Installer: `src-tauri/target/release/bundle/nsis/FrameShift Command_0.3.2_x64-setup.exe` (42.13 MiB).

SHA-256: `D17982605138A84A446D158C6B7CED5009B6F535B8369F2CD722311F29892473`.

Close FrameShift Command and run the installer to replace the production application. Its identity remains `com.frameshift.command`, preserving the existing database, preferences and plans. The native QA process used isolated synthetic data and did not replace the installed application.

To return to 0.3.1, close the app and reinstall the existing 0.3.1 installer. This patch introduces no database schema changes.

Source remains on `codex/fix-ship-identifiers`. This is a local build: no GitHub release, public update-feed change or merge to master has been performed for 0.3.2.
