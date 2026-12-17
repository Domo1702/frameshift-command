# Overlay and notification localization

## L5 implementation

The five companion captions and the migrated visual fields use the same
effective application locale as the main window. The Tactical HUD sends
Canvas artwork to its existing helper. Supported notifications store
presentation descriptors while retaining their original copy and event IDs.
The app has game and desktop overlay windows and no separate OS notification
centre or tray feature.
[Overlay inventory](LOCALIZATION_OVERLAY_INVENTORY.md) · [Notification architecture](LOCALIZATION_NOTIFICATION_ARCHITECTURE.md)

## L4 resource handoff

Overlay and notification namespace messages have Preview resources for all
six languages. The Surface Tracker uses the existing cross-window locale
stream. L5 integrates native HUD and remaining notification descriptions,
expiry and history paths. Translated resources alone leave those runtime
paths subject to their existing fallback behavior.
[L4 coverage](LOCALIZATION_TRANSLATION_COVERAGE.md)

## Existing delivery paths

| Surface | Authoritative source and rendering boundary |
| --- | --- |
| Surface Tracker and Exobiology Tracker | `surface.rs` and shared web entry (`?view=surface-tracker`, `?view=exobiology-tracker`), rendered by `SurfaceTracker.tsx` and `explorer/ExobiologyTracker.tsx`. |
| Discovery game notification | `explorer_overlay.rs` creates the `explorer-notification` window with `?view=notification-overlay` and publishes `notification-overlay-presentation`. `Notifications.tsx` renders its presentation payload. |
| Fleet Carrier and Navigation overlays | `carrier_overlay.rs`, `navigation_overlay.rs` and `companion_window.rs` create and update their views. `FleetCarrier.tsx` and `NavigationOverlay.tsx` display them. |
| Native Tactical HUD, VR and web HUD preview | Rust `hud_telemetry.rs`, `hud_adaptive.rs`, `hud_exobiology.rs`, `hud_notifications.rs`, `tactical_hud.rs`, `tactical_hud_desktop.rs`; C++ DirectWrite/DirectComposition or GLX/XShape and experimental OpenVR in `native/tactical-hud/`; React/Canvas preview in `src/lib/tactical-hud/`. Rust owns scene and visibility revisions. |
| Discovery history and in-app popups | `notifications.ts` wires the TypeScript manager and SQLite preferences. `notification-core.ts` owns queue, scoped archive, read/dismiss state and seen keys. `notification-presentation.ts` and `Notifications.tsx` present evidence, actions and details. Discovery producers still include Explorer, arrival, HGE, Powerplay and Navigation clients. |
| Operational alerts, HUD, and voice | Rust `alert_rules.rs` owns supported combat/mining rules, categories, severities and stable alert kinds. `operations.rs` / `OperationsRuntime.tsx` and HUD projections consume them. `hud_notifications.rs` handles separate HUD lifecycle and announces eligible speech with a selected owner. Shared source does not imply a shared persisted history today. |
| OS notification center and native tray | The audited source contains app popups and desktop/game overlay windows. No OS toast or app-owned tray integration was located. Keep native delivery an optional future scope decision and render it from the same structured events if approved. |

## One locale across visual surfaces

Acquire the active app locale and revision before rendering each webview, including overlays opened after a switch. All visual surfaces use the app locale by default, with separate speech configuration. Each webview updates text in place and adjusts its document language and native window title where needed. Publish a locale revision out of band from telemetry, then redraw native cards or rebuild the localized presentation only once where visible. Use canonical typed identifiers in IPC rather than replacing event names, IDs, numeric values or surface settings. Keep the HUD pipe/socket contract stable during the initial migration. Re-render existing visible alerts under their original ID, expiry, priority and seen state. The C++ helper currently compares title and expiry for animation retention. Update scene reconciliation as needed so translated titles alone cannot restart announcement animation. Verify generation guards and per-window delivery policy while minimized. The current main close path exits the process, so post-exit delivery requires an explicit lifecycle feature.

For native cards, render message keys in Rust and send bounded already-localized UTF-8. Existing `tactical_hud.rs::plain` and `native/tactical-hud/main.cpp::valid_text` enforce a 116-byte text field limit with control-character checks and a maximum of 12 rows. A 116-byte limit permits fewer Cyrillic characters than ASCII. Keep safe framing, validate UTF-8 in the native consumer, and bound content by bytes and display width without cutting at a partial code point or grapheme. Test worst-case text and plan a compatible protocol extension only if translation and measurement show it is needed.

## Fonts, sizing and performance

- Webviews currently use Segoe UI, Inter and system fallbacks. Start with system rendering, verify all six locales, and bundle a single tested permissively licensed Cyrillic/Latin fallback only if coverage differs. Document notices and font file origin if bundled. Measure aria labels, popup wrapping and keyboard focus at minimum window sizes.
- Windows already converts UTF-8 to UTF-16 and draws Consolas through DirectWrite. Review fallback/glyph coverage, grapheme-aware truncation, font metrics in defined cards, and per-monitor DPI handling.
- Linux `x11.cpp` uses an X font display list for code points 32–126 and strips high UTF-8 bytes before drawing. XWayland shares this code path. Move to a UTF-8 shaping and rasterization path with a reusable texture/glyph cache. Prototype Pango/Cairo with Fontconfig as one option and check GLX composition, dependencies, licenses and render latency before deciding. [Pango API](https://docs.gtk.org/Pango/) · [Fontconfig documentation](https://fontconfig.pages.freedesktop.org/fontconfig/)
- Validate SteamVR separately through the actual compositor and each used card/texture path. Confirm localized text in the headset and visibility after page, game, monitor and VR session changes.
- Store compact alternate translations for dense labels. Keep critical information and values legible with bounded wrapping or ellipsis after measurement. Tooltips can carry secondary context where input is supported. Preserve widget anchors, click-through and safe areas. Verify mixed DPI, different aspect ratios and fullscreen modes with text expansion and Cyrillic. Obtain baseline CPU, GPU and frame timing before changing text shaping or card invalidation.

## Notification structure and history

Keep the existing canonical gameplay decision and event identity. Add typed visual message IDs and arguments at each producer, preserving dual compatibility for old consumers, and map to separate speech fields at dispatch. Use a short visual title, complete message, semantic severity, localized action labels, and available relevant units. If an alert uses English text to affect decisions, add a typed classification with parity fixtures before replacing that text. Use the existing alert ID to update a visible card and the same action ID and scope to dismiss or navigate. Redraw critical messages without re-firing attention signals. Keep configured delivery modes, readiness, coalescing, gate decisions, priority, expiry and cooldown intact.

`notification-core.ts` records title/description with typed category, context and structured discovery details. `notifications.ts` persists per-scope archive version 1 under `notifications_history_v1:<scope>`. Preserve the original wording of historical rows with no reliable message ID. For new typed records, retain stored English/original display snapshots for downgrade and unknown-key fallback, while history renders structured entries in the current locale. Store canonical arguments where necessary, and never infer stable IDs from old translated text. Use an additive versioned decoder with tests of old/new/downgrade data, preserving seen keys, read/dismiss flags, visits, TTL and group identity. Locale changes must not call replay, receive, publish, beep, play speech, reset cooldowns or rewrite archive content. Already delivered OS toasts, if adopted, retain their send-time language. Native action IDs stay stable and the platform may limit which actions it displays. [Desktop Notifications Specification](https://specifications.freedesktop.org/notification/latest-single/)
