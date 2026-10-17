# FrameShift Command 0.9.0

This release promotes the verified System Search and HGE operations previews into production following the user's approval to publish both repositories and update master.

## Changes

- Arrival-focused HGE Finder: current-visit journal signals, original expiry, expired-observation inspection, predicted cards, same-faction matching, source freshness and contextual System Search details.
- System Search: compact intelligence workspace, station/service lookup, integrated exact-module Outfitting, local destinations, notes and compatible feature handoffs.
- Large-history performance: indexed journal intelligence reused across tab openings while accepting newer journal snapshots.

Existing provider rules, consent, cache/throttle behavior, live/replay and Commander separation, dashboard notifications, ships, materials, engineering and mining remain intact. Existing artwork is reused. No probabilities, guaranteed drops or unsupported in-game route/transfer actions are added.

## Production delivery

Production version is 0.9.0 with the existing `com.frameshift.command` identity and public update endpoint. The installer is signed with the existing updater key; the configured public key is retained. Windows Authenticode signing is not configured. Source remains in the private repository; the public download repository receives only the installer, detached updater signature and latest.json manifest.

Installed updater-enabled versions can check for and install this update in-app. Manual users can close FrameShift Command and run the installer. Production data remains in its existing application directory. The separate System Preview application and its data remain separate; preview users can switch back to production without copying preview databases or WebView files.

Back up the production data directory shown in Diagnostics while the app is closed before a manual rollback. The retained v0.8.0 installer can restore the previous application version; no database migration is introduced by 0.9.0. Restore a backup only into the intended production directory with the app closed.

## Validation and evidence

The feature acceptance passed TypeScript, 362 frontend tests and 79 distinct browser checks (one existing 3D viewer timeout passed on isolated rerun). Preview native checks covered eight window sizes, expiry, journal discovery/jump clearing, clipboard, restart, profile/replay separation and a 1,000-system history. Source commits: 35b9c0d and cca6761; System Search performance fix: 02b16e5.

Production build, native acceptance, signature/tamper checks, source audit and publication verification are recorded separately in the release-0.9.0 verification receipts. Production publication is performed only after those build and acceptance checks pass. Preview evidence remains documented in SYSTEM-SEARCH-INTELLIGENCE.md and HGE-OPERATIONS.md.

The stable build passed 362 frontend tests and 56 Rust tests. Production HGE and System Search acceptance passed eight native window sizes, restart persistence, clipboard, live journal changes, replay isolation and 1,000-system history checks. HGE tab switching measured 27–89 ms; System Search measured 22–45 ms. Installer signature verification used the unchanged production public key and rejected a deliberately modified installer.

Both GitHub releases contain exactly the installer, updater signature and latest.json, with GitHub asset checksums verified. The source repository remains private. A real v0.8.0 executable detected the published v0.9.0 update, displayed its release notes, preserved update preferences and downloaded it with native signature verification. The installer was not executed during this check.

Community reports may be stale or incomplete and cannot guarantee HGE drops, current station stock or complete exploration coverage. Native acceptance uses synthetic journals and cached reports; live provider availability varies. NSIS installation is not automatically executed during acceptance. Short windows scroll vertically; the existing large-bundle build warning remains.
