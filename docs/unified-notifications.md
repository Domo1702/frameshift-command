# Unified notifications — v0.10.1 Preview 2

This change belongs to the combined private `preview` channel. Explorer, Exobiology, Powerplay and all stable modules remain together under `com.frameshift.command.preview`. Production source, production data and the public updater feed are not promoted by this preview.

## Architecture

Journal/community detection → `emitNotification` → one `NotificationManager` → shared card on app/game surfaces → one per-Commander SQLite preference archive.

- `src/lib/notification-core.ts`: typed events, priority/fairness, bounded queue, relevance, expiry, persistent deduplication, read/dismiss state and history.
- `src/lib/notifications.ts`: application singleton and existing `get_preference`/`set_preference` persistence. No new database or journal writer.
- `src/components/Notifications.tsx`: shared popup, host, Settings controls, Dashboard Recent Discoveries and existing-module navigation. Missing destination records open a details dialog.
- `src-tauri/src/explorer_overlay.rs`: presentation-only native host. It receives the manager's ID/deadline; it does not run a second discovery detector or queue.
- Existing ArrivalTracker, Explorer journal detectors, Exobiology community hook and Powerplay journal-change detector produce events. The former module-specific popup renderers/queues are retired; compatibility exports use the shared component.

The game WebView commits its card and the native window acknowledges display readiness before the manager starts the common visible duration. Both uses the same ID, deadline and history record. A sound is requested once per active event and also deduplicated natively. Native expiry remains enforced if the main WebView stalls.

## Defaults and storage

Settings → Notifications → Display Location defaults to **FrameShift Command only**, **3 seconds**, all four categories enabled, sound off and overlay off. Other choices are Game only, Both, and Popups disabled. Duration choices are 3/5/8 seconds. Category switches govern new event collection; Popups disabled continues history.

Global settings use `notifications_settings_v1`. History uses `notifications_history_v1:<existing Commander scope>`. Each scope retains 250 records and 2,000 bounded deduplication keys. Clear History removes records while retaining deduplication tombstones. Old Explorer/arrival preferences are left intact, but are not used to silently enable the new game delivery mode. Per-Commander detection thresholds, provider consent and advanced Explorer event filters remain in their existing workspaces.

Recent Discoveries appears below Dashboard AI, showing the latest three relevant finished records. View All includes older systems. Read, dismiss, clear and category filters use real stored state. System changes suppress irrelevant queued/current popups; older records remain in the archive. Replay, historical journal imports and reconnect baselines do not create live notices. Restart restores history without replaying pending popups.

At most one notification is active per surface. High-priority events lead, with at most two urgent events before the oldest waiter and a ten-second ageing rule. A thirty-second queue wait expires to history; stale/future reports and expired evidence are history-only. Display-mode changes end the current presentation without replay on a new surface. A failed game preparation may fall back to the app only when Both was selected.

## Evidence and values

Severity and verification are separate. Amber identifies potential/predicted or reported opportunities; red requires a supported valuable or significant event; ordinary confirmations remain teal. HGE journal expiry and mining reserve/hotspot provenance are preserved. Pristine reserves alone are not a confirmed hotspot.

Exobiology estimates use existing species/cartographic reference calculations; bonuses are excluded and biological counts alone never establish a species payout. Canonn sightings have no supported organism observation timestamp: they are recorded as **community-known, history only**, with unknown observation date. Retrieval time/body update time is not treated as a new biological discovery. Powerplay alerts use fresh meaningful journal changes; no fabricated strategic percentages or stale community changes are promoted to live alerts.

## Native overlay safety

The Windows host identifies `EliteDangerous64.exe` through its process image path and measures the actual client rectangle in physical pixels. It does not read game memory, inject code, hook DirectX or modify game files. A preview-only synthetic-window override is available solely to the test harness.

The overlay is transparent, click-through, no-activate, topmost and absent from the taskbar. It follows game client bounds and the relevant monitor DPI. Manual monitor placement is limited to the intersection with the game client. It hides when minimized or another application has focus. WinEvent foreground/minimize/location notifications wake its worker, with a slow fallback; own overlay location events are excluded to avoid feedback. Main WebView background throttling is disabled for live detection while minimized.

**Compatibility:** exclusive fullscreen is unverified and can hide desktop overlays. Actual Elite Dangerous windowed/borderless acceptance, physical monitor changes and physical DPI changes remain manual unless explicitly recorded in the verification receipt. Automated Win32 target tests must not be described as actual gameplay verification. The full foreground run was interrupted repeatedly in this desktop session and is not marked passed. Partial show/style/timing evidence is recorded separately from accepted packaged-app tests.

## Test locally

1. `npm run check`
2. `npm test -- --maxWorkers=4`
3. Load `scripts/rust-env.ps1`, then `cargo test --manifest-path src-tauri/Cargo.toml --features desktop,preview --lib`.
4. `npx playwright install ffmpeg` once for the animation recording, then `npx playwright test` with Edge installed.
5. `npm run desktop:preview` builds the existing isolated combined Preview.
6. Set `TAURI_DRIVER` and `EDGE_DRIVER`, then `node scripts/notification-smoke.mjs` for packaged WebView/SQLite/synthetic Win32 validation. Run separately from browser tests: both manipulate foreground windows. The script uses its own ignored Preview data directory and synthetic journals, never the user's game journals. Set `NOTIFICATION_APP_ONLY=1` to run packaged app/persistence acceptance separately when the desktop cannot retain synthetic-game foreground focus.

## User game acceptance

Install the private Preview over the existing Preview, keep stable installed, and open Settings → Notifications. Choose Game only or Both, enable overlay, use Automatic monitor and Centre, then click Test overlay and return to the game. The test is explicitly labelled and never enters live history.

Verify fresh discoveries in windowed and borderless modes; test all three durations, top/bottom/centre, all sizes, opacity, moving between monitors and Windows scaling. Confirm that keyboard/mouse controls continue working, Alt-Tab hides the notice, minimization hides it, and an expired notice does not reappear. Confirm app/game Both produces one history record and one sound. Do not assume exclusive fullscreen support.

Return to stable by closing Preview and opening the existing production shortcut. Uninstall only FrameShift Command Preview if desired; retain Preview data/notes first. No production reinstall or database rollback is needed. Journals remain read-only.

## Delivery gate

See `unified-notifications-verification.json` for actual completed checks, installer checksum and limitations, and `screenshots/unified-notifications/` for synthetic QA evidence. Private prerelease only. Stop for user acceptance; no master merge, public release or production updater change.


## Preview 3 card refinements

Dashboard history again uses detailed coloured cards, including discovery descriptions, material/species information, source and supported base-value estimates. HGE/mining keep amber/red opportunity colours; Exobiology is green on both the shared popup and history, with prediction/verification labels retained. Powerplay merit changes no longer produce notices; merit tracking, rank changes and significant system-change alerts remain intact. Older merit notices are hidden from the dashboard without deleting the stored archive.

These refinements are included in the private 0.10.1-preview.3 installer. See `notification-card-refresh-verification.json` for its build receipt. The earlier unified-notifications receipt remains the historical Preview 2 baseline.


## Preview 4 dashboard and noise refinements

Current behavior supersedes the original latest-three/View All dashboard described above: all current-system-visit notices appear in compact, internally scrollable cards. The stored visit identifier survives restart within the same visit and changes on system transitions; earlier visits and legacy unowned notices are not shown. Clear History now removes only the active visit's notices. Archive retention and persistent deduplication stay bounded as before.

Route-update and route-destination status messages no longer enter the notification manager. The retired switches are removed; old enabled values are inert. Discovery and potential-world producers, route functionality, green Exobiology, and the earlier merit suppression are preserved. See `current-system-discoveries-verification.json` for the private Preview 4 build receipt. Prior receipts remain historical.

## Mining body snapshots — stable 0.10.1

Arrival mining notices use explicit parent-body names from journal/Spansh data, falling back to the standard ring-letter suffix for ring-only observations. One group owns all that body's current rings/resources. A changed group updates the same queued, visible or completed record in its original visit. Timer, notification ID, dismissal and sound deduplication are preserved; a completed group is never queued again solely because another resource arrived. Snapshot replacement also permits corrected counts and community-to-journal upgrades without retaining a stale duplicate resource.

Structured resource rows carry their own source and pristine/unknown status. Mixed-source summaries are labelled mixed evidence rather than treating a community resource as journal-confirmed. App/game popup rows are bounded to four; the current-visit dashboard card retains the full resource list. Group updates are forwarded through the existing native adapter with the same presentation ID and deadline. No native protocol or data identity changes are required. Existing archive records are not migrated.

Validation in the pending source revision: 464 frontend tests and 17 focused Edge notification/history checks passed, plus TypeScript. Stable 0.10.1 packaged app-only acceptance additionally verifies the grouped body record and silent later-ring update; actual-game overlay acceptance remains manual. The user authorised stable 0.10.1 publication on 26 October 2026; see RELEASE-0.10.1.md for fresh packaged checks.

## 0.10.2 Preview 2: separate dashboard panels

The mixed dashboard history view is superseded by Mining, HGE and Exobiology panels with independent lists/counts/clear controls and module navigation. The projection/notification manager still stores all four categories and delivers their configured popups. Powerplay does not render in these three discovery panels. A category-scoped clear removes matching records and pending/current presentations only within the active visit; other categories/visits and deduplication tombstones are preserved.

Visit ownership, archive limits, duplicate suppression, mining body snapshots, estimated-value qualifications and detail routing are retained. Read/dismiss actions remain available per entry. Empty panels state that nothing is recorded, never that no opportunities exist. Narrow content widths stack the panels. Native/browser evidence and installer checksum are in discovery-panels-verification.json; publication remains local Preview only.

## 0.10.2 Preview 3: immediate Exobiology dashboard findings

Exobiology records now render in their current-visit panel on receipt, including while queued or displayed in a popup. They no longer require popup completion. HGE and Mining retain their existing post-popup dashboard timing. Popup queue fairness, configured duration, source/value evidence, category settings, deduplication and replay isolation remain intact. The native watcher targets changed journal files and retains initial import and full error/periodic recovery scans. See exobiology-latency-verification.json for packaged timing and regression results.
