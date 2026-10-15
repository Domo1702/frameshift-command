# Centred discovery notifications and system history

Console Preview **0.5.0-preview.3**, private branch `codex/dashboard-ship-console`.

New HGE/mining notices appear in the **centre of the application window for three seconds**, with at most two visible at once. Each queued notice receives its own visible lifetime. Popups leave keyboard focus alone, support manual closing and keep their existing contextual HGE Finder/Mining actions. Reduced-motion preferences are respected.

When a popup completes, is closed, or is opened for research, its card moves to **System notifications below AI Search** on the dashboard. Cards remain available through page changes, scans, docking and same-system Location refreshes. The area is responsive and uses normal vertical scrolling when required.

Both popups and retained records clear when the current system changes. Commander changes, replay and disabling arrival alerts also clear them. The storage key uses Commander and system identity, independently of ordinary observation timestamps. History is kept in memory for the current app session and is excluded from saved UI preferences. Restarting the app stays quiet and does not replay old discoveries.

Retained cards are labelled **Recorded** with a timestamp. HGE descriptions say signals were **observed**, with a warning that signals may expire. Historical cards do not claim that an expired HGE is still active. Prediction, journal confirmation and community-source classifications remain distinct; no discovery or Pristine verification rule was relaxed.

## Implementation

- `ArrivalAlerts.tsx`: queued → centred popup → history lifecycle, timer/visibility cleanup, safe system/profile/replay handling, recorded-card rendering and navigation.
- `arrival-alerts.ts`: stable system-history identity and typed record metadata, alongside the existing evidence tracker.
- `store.ts`: ephemeral notification records shared between the global alert controller and dashboard; deliberately omitted from persistence.
- `Dashboard.tsx`: history area directly below the existing AI widget, preserving the four main sections.
- `arrival-history.css`: centred popup placement, responsive retained cards and short entrance transitions.
- Settings help and focused automated tests updated.

## Verification

TypeScript and all **313 frontend tests** passed. Five existing console/responsive browser tests passed, followed by the dedicated lifecycle test: centred geometry, exact three-second lifetime, placement below AI, working navigation, retained cards after same-system refresh, narrow-window overflow checks and clearing on the next jump. Unit tests also cover expiry labels, profile/replay isolation, paused visible lifetime, queueing and manual dismissal.

The optimized Windows NSIS preview build passed. Native journal-ingestion acceptance checks and artifact hashes are recorded in the [build receipt](dashboard-notification-history-build.json) and [native evidence](dashboard-notification-history-native-verification.json).

[Centre popup](screenshots/notification-history/centre-popup.png) · [Retained below AI](screenshots/notification-history/below-ai.png) · [Native retained HGE cards](screenshots/notification-history/native/below-ai-history.png)

The isolated installer is `.tools/console-preview/FrameShift Command Console Preview_0.5.0-preview.3_x64-setup.exe`. It updates Console Preview only, using its existing separate identity/data directory. Production remains unchanged, and production automatic update installation stays disabled in the preview. Close Console Preview and reopen production to return to the installed production app. No public release, production-feed change or master merge is included.
