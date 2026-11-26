# FrameShift Command v0.12.3

The Settings screen now groups its controls into seven categories. Sections start collapsed, and opening a section closes the previous one. Narrow windows place the category menu above the selected section. Control values, connection preferences and Commander data use their existing storage.

- Journal import is under **Journal Connection → Journal folder**.
- Text size, navigation layout, window controls and replay are under **Display & Replay**.
- Popup delivery, discovery categories and the game overlay open separately under **Notifications & Overlay**.
- Elite Intel is under **Integrations → Elite Intel**. Its optional local connection opens FrameShift pages and requires a compatible Elite Intel server. [Developer protocol](ELITE-INTEL.md).
- Backups, diagnostics, version information and update checks are under **Data & Updates**.

[Public release and installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.3)

## Verification

TypeScript, 753 frontend tests and 75 affected browser tests passed. The packaged Windows app passed the Settings disclosure and update entry point checks. Using a local test server, it opened all 18 advertised pages and retained Commander and replay selection. The upgrade from v0.12.2 preserved synthetic journal data, Commander records, saved layouts, preferences and provider consent. The original updater key verified the installer and rejected a modified copy.

[Packaged Settings](screenshots/settings-0.12.3/display-and-replay.png) · [Native results](release-0.12.3-settings-verification.json) · [Upgrade results](release-0.12.3-upgrade-verification.json) · [Signature results](release-0.12.3-signature-verification.json).

## Publication

Master and Preview contain the tested source. The v0.12.3 tag identifies the release build. The public and private releases carry matching installer, signature and update manifest checksums. The v0.12.2 Windows app detected the release and verified the signed download. The v0.12.3 app reports that it is up to date. The combined Preview v0.12.3-preview.2 also passed the packaged Settings and local WebSocket checks.

[Public artifacts](release-0.12.3-publication-verification.json) · [Private release](release-0.12.3-private-publication.json) · [Updater verification](release-0.12.3-updater-verification.json).
