# FrameShift Command 0.3.1

The user approved promoting the tested dashboard and engineering preview to both GitHub repositories. This stable release uses the existing production identity `com.frameshift.command` and existing updater public key. The earlier engineering preview remains a separately named application with separate storage.

## Included changes

- Cinematic Commander banner, distinct Current System card, polished HGE/mining summaries and responsive landscape/portrait dashboard layouts.
- Engineers Overview, Engineering Planner, verified ship/Odyssey Unlock Tree and Pinned Blueprints.
- Journal/derived/manual/unknown requirement evidence, absolute contribution totals and preserved rank-only access updates.
- Compatible module/blueprint planning, shared remaining-roll budgets, separate experimental fixed costs and verified equipment-specific Odyssey modifications.
- Persistent per-Commander goals, material deficits, existing trader conversions and matching ship/slot engineering progress.
- Existing journal reads, profile switching, replay isolation, layouts, builds, manual pins, provider consent and production updater integration retained.

## Validation

- TypeScript and production frontend build passed.
- 136 frontend tests, 38 Rust tests and 13 relevant Edge browser flows passed.
- Packaged production 0.3.1 tested using isolated synthetic SQLite/journals/WebView at eight outer-window sizes, including 1080 × 960 and the supported minimum. Copy, journal updates, actual profile/Live/Legacy/replay isolation and native process restart passed. [Native report](release-0.3.1-native-verification.json).
- The installer’s updater signature was verified offline against the production public key using the updater’s Minisign verification library. A modified installer buffer was rejected. The existing key was reused, not rotated.
- Publication uploads verify artifact sizes and SHA-256 digests; the public feed is checked anonymously after publishing. Public delivery includes installer artifacts only; private source stays in `Domo1702/frameshift-command`.
- Post-publication native verification: an older updater-enabled client detected 0.3.1, displayed its release notes and verified the downloaded installer signature without invoking installation. [Updater verification](app-updates-verification.json).

## Delivery

- [Public release and installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.3.1).
- [Private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.3.1).
- Existing updater-enabled installations can check Settings → Check for updates or detect the new release during normal startup/periodic checks.
- A manual install uses **FrameShift Command**, preserving the production storage namespace and existing plans/preferences. Engineering-preview goals remain in that preview’s separate database and are not silently copied into production.

Installer SHA-256: `E441A3EE69FF0448DF2AA9CE4522A27BDFE6DE29BA95E47473B9FE1935E98FDA`.

Updater signing is configured; Windows Authenticode signing is not. Gameplay conditions that journals cannot establish remain manual/unknown. Roll budgets remain estimates, and physical-monitor/other-DPI/live-game acceptance limitations are documented in the [engineering preview report](ENGINEERING-PLANNER-PREVIEW.md).

Production screenshots are stored in `docs/screenshots/release-0.3.1/`; all contain synthetic QA data only. The publisher and update smoke tests never intentionally invoke updater installation during verification.
