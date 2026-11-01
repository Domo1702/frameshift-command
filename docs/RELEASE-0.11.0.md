# FrameShift Command 0.11.0

User-approved promotion of the combined Preview 6 feature set: Fleet Carrier companion, opt-in offline Windows/Kokoro voice library, reference-style notifications, consistent Exobiology cards and saved vertical dashboard resizing.

Production retains identity `com.frameshift.command`, its database/settings/WebView paths and the original signed updater trust/feed. Preview retains its isolated identity and disabled production updates. No data is copied from Preview into production. Journals remain read-only and no installer is executed automatically.

[Feature details and carrier limits](carrier-companion.md) · [Offline voice setup/limits](local-ai-voices.md) · [Notifications](notification-reference.md) · [Discovery resizing](discovery-resize.md). Historical Preview reports describe their original builds.

Update via Settings → Check for updates or close FrameShift and run the [official installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.0). Before downgrading, export a private SQLite backup and preserve production data/WebView preferences, then close the app and reinstall v0.10.10. Never replace production data with Preview data.

Validation and publication receipts are added after the signed release checks. Actual game fullscreen, physical dragging/passthrough and closing Elite were not performed automatically. The carrier countdown has no game-process/focus gate, and disconnected-watcher operation was verified.

## Validation

Signed Windows build and TypeScript passed; **686 frontend tests, 133 stable-feature native tests (two ignored), and 16 targeted browser checks** passed. The packaged stable executable uses production identity with updater support, and the carrier companion passed while Elite was not running. Recorded schedules, deadline waiting, cancellations, matching arrivals, service display, position/restart and Commander/replay isolation passed with synthetic read-only journals. Voice announcements remain disabled by default.

The real v0.10.10-to-v0.11.0 executable upgrade preserved balances, inventory, ships, engineers, missions, layouts, provider consent, Explorer workspace, custom goals and journal rows/offsets. The new discoveriesHeight preference was added as its automatic/null default. The original updater key verified the installer and its trusted comment; a modified installer was rejected. No installer or installed application was changed during acceptance.

[Validation](release-0.11.0-validation.json) · [Stable native receipt](release-0.11.0-native-verification.json) · [Upgrade](release-0.11.0-upgrade-verification.json) · [Signature](release-0.11.0-signature-verification.json) · [Source audit](release-0.11.0-source-audit.json). Actual Windows component captures: [carrier tab](screenshots/release-0.11.0/native-1080x960.png), [overlay](screenshots/release-0.11.0/native-overlay-420.png). Native viewport and outer-window dimensions are recorded separately; WebDriver viewport changes are not claimed as physical outer-window resizing.

## Publication acceptance — 1 November 2026

Published [public stable downloads](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.0) and the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.11.0) from source commit `d4a633e4549603269650f379f145b38403459065`. The same installer, signature and manifest hashes are present in both releases. Private Master and Preview were fast-forwarded together; the immutable source tag points to that tested release commit. Publication documentation is added afterward on both branches. The public README is updated at `01f19f008f48cbefc046d9a7a7156303fe4ec66d`, and the private README documents the same current feature set.

A real v0.10.10 executable detected v0.11.0, displayed the exact reviewed notes at portrait/narrow/landscape sizes, retained updater preferences and downloaded/verified the signed installer. The current v0.11.0 executable correctly returned no newer update. Installation was not executed.

[Public artifacts](release-0.11.0-publication-verification.json) · [Private mirror](release-0.11.0-private-publication.json) · [Updater acceptance](release-0.11.0-updater-verification.json) · [Public README](release-0.11.0-public-readme.json).
