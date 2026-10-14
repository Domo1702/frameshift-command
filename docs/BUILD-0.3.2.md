# FrameShift Command 0.3.2

Corrects the journal-to-Coriolis ship identity mapping across all 47 supported hulls. The 48th shipyard entry, Lynx Highliner, remains recognised by name but has no bundled hull statistics. Shared identities now drive Commander shield readings, fleet hull drafts and SLEF import/export; older FrameShift armour identifiers remain importable.

Also corrects shield capacity for resistance-engineered generators with Fast Charge and other known experiments that do not alter capacity. Strength-changing or unknown experiments still require actual journal modifiers.

## Verification

- TypeScript and production frontend/Windows NSIS builds passed.
- 281 frontend tests and seven relevant Edge browser tests passed.
- The packaged production application switched through all 48 shipyard identifiers using synthetic Loadout events and the native journal watcher. All 47 supported hulls displayed shield capacity; Lynx remained explicitly unavailable.
- Synthetic Kestrel resistance engineering plus Fast Charge displayed the expected capacity. Native restart retained that loadout, and the app did not modify the synthetic journal.
- The primary 1080 x 960 native window had no horizontal page overflow.
- The installer signature was verified against the existing production updater public key; modified installer bytes were rejected. Windows Authenticode signing is not configured.
- A packaged 0.3.1 client detected the real public 0.3.2 feed automatically, displayed matching release notes and verified the downloaded installer signature. Update-check preferences persisted and synthetic journal state remained unchanged. Installation was not invoked during verification.
- The packaged 0.3.2 client reports up to date against the published feed. [Native updater report](app-updates-verification.json).

See [native verification](build-0.3.2-native-verification.json) and [artifact metadata](build-0.3.2.json). Screenshots contain synthetic QA data only.

## Delivery

Installer: `src-tauri/target/release/bundle/nsis/FrameShift Command_0.3.2_x64-setup.exe` (42.13 MiB).

[Public installer release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.3.2). The existing production automatic-update feed now offers 0.3.2. Installed updater-enabled clients can use Settings → Check for updates or detect it during the normal automatic check.

SHA-256: `D17982605138A84A446D158C6B7CED5009B6F535B8369F2CD722311F29892473`.

Close FrameShift Command and run the installer to replace the production application. Its identity remains `com.frameshift.command`, preserving the existing database, preferences and plans. The native QA process used isolated synthetic data and did not replace the installed application.

To return to 0.3.1, close the app and reinstall the existing 0.3.1 installer. This patch introduces no database schema changes.

The user explicitly authorised publishing the automatic update after the local build passed verification. Source remains on the private `codex/fix-ship-identifiers` branch; master has not been modified for 0.3.2. Only installer, updater signature and manifest assets were published to the public installer repository.

See [publication verification](release-0.3.2-publication-verification.json) for the public asset hashes and anonymous feed check.
