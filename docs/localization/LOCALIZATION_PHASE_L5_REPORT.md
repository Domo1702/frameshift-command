# FrameShift 2.0.0 Phase L5 completion report

## 1. Executive summary

Phase L5 localized the five app-owned companion captions, live Tactical HUD
readouts, Navigation and Surface Tracker states and supported visual
notifications. Resource validation passed for all six packs. Overall
acceptance remains partial. Remaining runtime copy, native game/VR/Linux
acceptance and native-speaker review are tracked individually.

## 2. Repository and branch

The work is in the existing `2.0.0` working tree at `35d0a49`. Local HEAD
and the local `origin/2.0.0` ref are zero commits apart. L0–L4 edits remain
in the working tree. Changes and builds are local to this phase.

## 3. Phase L4 handoff

L5 reused the completed L4 catalogues, English fallback, Preview readiness,
independent speech settings, terminology evidence and the existing revision
stream. Newly extracted copy extends the same two namespaces.

## 4. Architecture

The Rust decision and telemetry boundary is unchanged. The main WebView
paints the existing Tactical HUD artwork and passes it to the native helper.
Five app-owned native captions read the same JSON as React. New events
carry optional structured visual copy alongside their old text.

## 5. Files created

`src/lib/notification-copy.ts` renders archive and overlay descriptors.
`src/lib/tactical-hud/copy.ts` links HUD artwork and notice presentation
to the existing translation engine. The six architecture and inventory
documents and this report are new.

## 6. Files modified

Changed the existing companion creation and locale update modules,
Tactical HUD scene, paint, cache and notice presentation, the unified
notification manager and its producers, the two tracker presentations,
12 resource files, localization regression tests and the existing guides.

## 7. Overlay architecture audit

Five companion WebViews and the compositor/VR helper are the runtime
boundaries. Tauri labels select the webview. Rust publishes the existing
projection. The browser Canvas owns text and layout in the compositor
texture path. [Overlay architecture](LOCALIZATION_OVERLAY_ARCHITECTURE.md)

## 8. Notification architecture audit

Gameplay and observational producers feed the existing notification
manager. It validates input, archives, deduplicates and queues once.
The existing app and overlay paths use the same rendered event.
The separate Tactical HUD engine receives existing gameplay decisions
and retains its own queue. [Architecture](LOCALIZATION_NOTIFICATION_ARCHITECTURE.md)

## 9. Overlay modules localized

Surface, Navigation, Carrier, Exobiology and Discovery use native
captions. Newly migrated WebView text covers Surface guidance and route
status. Newly migrated live HUD text covers combat, mining, exobiology
and the general ship/navigation mode.

## 10. Overlay widgets localized

The repository exposes four configurable common layout slots and a fifth
prospector slot for mining. Localization modifies text inside the existing
cards. The table counts slots per mode, including shared slots.

| Surface or mode | Existing layout slots | Localization and verification | Open |
| --- | ---: | --- | --- |
| General and notification mode | 4 | Live telemetry card labels and offline browser locale checks | Raw captured context, compositor review |
| Mining | 5 | Live labels, advice tier, known material terminology and scene regressions | Selected dynamic details and native game |
| Exobiology | 4 | Live labels, sample states, measurement and terminology scene checks | Existing tracker guidance and native game |
| Combat | 4 | Live labels, safety notices and scene regressions | Dynamic advisories and native game |
| Tactical HUD exploration or trade/engineering | 0 | Existing functionality stays in its current trackers and views | No standalone HUD layout in the registry |
| Companion WebViews | 5 views | Shared captions, Surface and Navigation switching tests | Full native visual sweep |

## 11. Overlay configuration

Existing localized configuration controls continue to follow the WebView
locale. Translation leaves profiles, widget IDs, locations, size, opacity,
click-through and shortcut values intact. Some diagnostics and scenario labels
remain English.

## 12. Cross-window synchronization

Native captions read the committed application language after scheduling
the update on the window thread. The locale session still subscribes before
its initial read and rejects old revisions. HUD repaint uses the existing
serialized scene queue and drops old-language artwork when superseded.
[Contract](LOCALIZATION_CROSS_WINDOW_SYNCHRONIZATION.md)

## 13. Runtime language switching

All six effective languages applied across the packaged Windows main
window and the Surface Tracker. Switching from a French to a Russian
journal header updated the open tracker, and the synthetic journal stayed
byte-identical to the test input. The browser exercised six languages
offline with Navigation and Surface Tracker open and no network requests.

## 14. Structured notification descriptors

Optional `localizedCopy` adds a title key and a detail template with named
values. The renderer validates declared keys and required argument types
before using the current locale. The prior typed hull detail is retained.
Selected native HUD notifications also carry a visual key and optional
typed detail.

## 15. In-app notifications

New supported notices render translated titles and supported values
with unchanged identity and expiry. The existing popup, detail dialog
and history use the same shared presentation function.

## 16. Overlay notifications

Discovery receives the existing presentation payload, now with additive
descriptor fields. WebView switching updates the visible copy without
changing ready/ack, expiry or game visibility rules. The compositor
updates existing artwork for the selected safety notices.

## 17. Native desktop notifications

App-owned companion OS captions are localized. There is no existing
Windows Action Center or Linux notification daemon delivery feature.
[Native surfaces](LOCALIZATION_NATIVE_NOTIFICATIONS.md)

## 18. Native menus and system tray

No custom application menu or system tray integration was located.
The platform's own controls use the operating system locale.
The fatal renderer recovery caption is an app-owned English exception.

## 19. Background notifications

The existing Windows foreground checks, minimized WebView behavior and
main-window exit policy remain in place. Delivery with a live game in
the foreground remains unverified. The application adds no new background
service.

## 20. History implementation

Structured copy uses optional existing archive fields. Displays resolve
at read time, retaining the stored English/original copy. Storage version,
deduplication and read/dismiss state are preserved.
[History contract](LOCALIZATION_NOTIFICATION_HISTORY.md)

## 21. Historical compatibility

Legacy title and detail remain readable with no inferred IDs. A malformed
or unknown descriptor falls back on a field-by-field basis. Existing typed
hull descriptions retain their translation support.

## 22. Notification actions

The existing buttons continue to use translation resources while dispatching
their previous action and destination values. Updated notification settings
show translated category names and queued-test feedback.

## 23. Deduplication

The locale regression checks that rendering in French and Russian preserves
the accepted event, serialized archive and seen key. Re-receiving the same
event after the switch is suppressed. Stable compositor animation identity
is based on card ID and expiry.

## 24. Notification queues

Existing clock, capacity, queue order and expiry remain under their original
manager and engine. The active-notice locale test retained the original
expiry and one acceptance callback.

## 25. Critical warning validation

Selected existing hull, fuel, shields, heat, attack, interdiction, limpet and
cargo notices have localized titles. Hull integrity uses typed numeric
detail. Existing source priority controls the visual styling. Specialized
warning bodies and native-speaker second review remain open.

## 26. Terminology

Live mining and biological cards resolve known mineral, motherlode, species
and variant IDs via the L3 dictionary. Material tracking uses the registry.
Unknown values and source-specific names use the existing fallback.
Canonical matching and game calculations are untouched.

## 27. Locale-aware formatting

Shared formatters preserve coordinate precision and the original units
in the HUD. Surface and HUD number fields and supported reward, notice,
distance and credit arguments follow the application locale.

## 28. Layout

Existing Canvas draw widths and desktop layout profiles constrain the
translated artwork. The overlay windows retain their original anchors
and click-through. Inspect dense German, French and Russian layouts in
physical game and mixed-DPI configurations before release.

## 29. Unicode and fonts

The bundled upright and italic Roboto Condensed fonts each contain all
17 sampled Latin and Cyrillic characters. The normal texture path keeps
the WebView's text shaping. The X11 emergency text path remains ASCII.

## 30. Visual acceptance

The native Windows screenshot used the existing 320 × 550 Surface Tracker
window. The Cyrillic status wrapped within the window and the compass
remained visible. The first capture exposed inherited literal translations
of heading and bearing. The rebuilt Preview verified corrected navigation
wording in the Russian compass, with the other four Preview translations
edited for the same context. Native VR, mixed monitor scaling and game
fullscreen remain unverified.

## 31. Coverage by surface

The overlay namespace contains 479 semantic messages. The notifications
namespace contains 168. Application runtime coverage includes the migrated
fields and preserved exceptions in the inventory.
[Surface inventory](LOCALIZATION_OVERLAY_INVENTORY.md)

## 32. Coverage by language

Each locale has 3,867 structurally complete messages, with zero missing,
invalid or flagged English carryovers. Five native-speaker reviews remain
pending.

| Locale | Overlay resources | Overlay runtime | Notification resources | Notification runtime | Visual review |
| --- | ---: | --- | ---: | --- | --- |
| en-GB | 479/479 | Selected surfaces | 168/168 | Migrated events | Browser and Windows smoke |
| de-DE | 479/479 | Selected surfaces | 168/168 | Migrated events | Automated switching |
| fr-FR | 479/479 | Selected surfaces | 168/168 | Migrated events | Automated switching |
| es-ES | 479/479 | Selected surfaces | 168/168 | Migrated events | Automated switching |
| ru-RU | 479/479 | Selected surfaces | 168/168 | Migrated events | Automated switching and Windows capture |
| pt-BR | 479/479 | Selected surfaces | 168/168 | Migrated events | Automated switching |

[Coverage and measurement definitions](LOCALIZATION_TRANSLATION_COVERAGE.md)

## 33. Supertonic regression

The existing English capability, queue and voice transport passed the Rust
and frontend regression suites. Visual locale changes do not enqueue sound
or voice. Actual model playback and listening remain open. No L6 inference
work is included.

## 34. Frontend tests

TypeScript, ESLint, terminology and resource audit checks passed.
Vitest passed 4,519 tests across 123 files. The 3,867 English semantic
messages are represented by 3,875 physical string leaves.

## 35. Rust tests

The Windows MSVC release all-features library harness passed 436 tests,
with 13 ignored. The new caption test checks all locale/window pairs and
English fallback. Rust formatting and offline Clippy passed. Both native
Tactical HUD CTest targets passed.

## 36. Integration tests

The full browser regression suite passed 275 tests in 3.1 minutes before
the compass copy corrections. The final focused suite passed all 23
tests in 1.2 minutes with one worker, including the added compact-card
language regression. An earlier parallel focused run had two timing
failures in sound counting and dismissal while Clippy was running. The
isolated run passed both.

## 37. End-to-end notification scenarios

A compact discovery card switched from English to French and Russian
with its original DOM node, event ID and dimensions still valid at
360 × 220. The browser fixtures also verified four notification categories,
sound, deduplication after restart, the existing HGE action and one
shared history item for dual delivery. Native game-focus delivery remains
an open manual check.

## 38. Windows runtime

The isolated x64 Preview smoke verified switching, read-only journal
detection, settings after restart and speech-language independence. The
Windows window manager reported the localized Russian tracker caption.
The WebView rendered the Russian surface guidance. The test launched the
staged executable and used synthetic journals.

## 39. Linux runtime

Native Linux execution and packaging remain untested. WSL is not
installed on this host. The browser's simulated Linux scenario and
platform-independent logic tests cover only their respective boundaries.

## 40. Build and packaging

The production frontend build, combined Tauri Windows Preview and
x64 NSIS packaging passed. The staged installer contains 69,442,339
bytes. Its SHA-256 is
`ad183d3dd0dcba1ff1fc79ff455fff4964f9bcae79e025fabc810466cdf6574a`.
Native smoke used the staged executable. Clean install and upgrade are open.

## 41. CPU and memory

The same Windows workstation served the retained L4 and final L5 Preview
bundles over loopback. Edge 158 ran one warm-up and seven interleaved
samples per build. The heap entry measures browser JavaScript heap at main
startup. Edge DevTools `TaskDuration` measures accumulated renderer work
from the start of instrumentation to the Surface Tracker heading.

| Measurement | Before L5 | After L5 | Difference |
| --- | ---: | ---: | ---: |
| Main startup median | 267.8 ms | 272.4 ms | +4.6 ms |
| Surface Tracker opening median | 213.5 ms | 217.0 ms | +3.5 ms |
| Surface Tracker renderer task duration median | 143.4 ms | 144.2 ms | +0.8 ms |
| Main startup JS heap median | 18,507,126 bytes | 18,782,248 bytes | +275,122 bytes |
| Entry JavaScript gzip bytes | 1,006,923 | 1,025,446 | +18,523 |
| Offline application locale switch median | 15.8 ms in the L4 run | 13.4 ms | −2.4 ms across runs |
| Existing overlay locale update median | 17.2 ms in the L4 run | 14.8 ms | −2.4 ms across runs |
| Notification dispatch | Unmeasured | Unmeasured | — |
| Native compositor CPU and process memory under load | Unmeasured | Unmeasured | — |

The switch baseline comes from the earlier L4 run on the same host and
route. The difference is descriptive. These samples cover browser launch
and update costs. Native Windows/Linux CPU and process memory under
game load require a representative game session.

## 42. Overlay rendering performance

The overlay startup test waited for the Surface Tracker heading in an
already-open browser context. Seven English-to-German switches made zero
network requests. The browser data does not measure native texture
composition or VR frame time.

## 43. Notification delivery performance

The end-to-end notification behavior suite exercises focus, preview
destination, popup timing, suppression and reloading history. A comparable
L4-to-L5 native in-game dispatch timing was unavailable on this workstation.
No Windows or Linux notification-centre timing applies to the current app.

## 44. Known limitations

The heuristic scan reported 290 frontend and 469 native candidates for
review. Those counts include technical and data fields. Unmigrated
runtime prose includes tracker guidance, Navigation schedule
and warning detail, some historical records, several Tactical HUD scene and
editor strings and the Windows recovery caption. Linux fallback text and
physical native window modes require acceptance.
[Issue inventory](LOCALIZATION_TRANSLATION_ISSUES.md)

## 45. Outstanding linguistic review

All five L5 locales remain Preview drafts with a targeted editorial pass.
A native speaker and, for safety warnings, a second reader must verify
terminology, evidence strength and fit. The L3 game-term gaps remain open.

## 46. Manual acceptance

Verify game-foreground notification presentation, animation and legibility
in all six locales, desktop and VR, compact/wide and mixed DPI. Validate
clean install/upgrade, native Linux and audible English Supertonic. Some
runtime surfaces still require semantic descriptors before full acceptance.

## 47. Documentation

The established localization directory contains the overlay architecture
and inventory, notification architecture and history, cross-window contract,
native notification notes and coverage and readiness updates. All 15
requested documents exist.

## 48. Phase L6 readiness

The existing structured visual descriptors and original event payloads
are available for the L6 handoff. The current speech queue and English
templates continue to operate through their previous capability gate.
L6 has not started.

| Surface | Localized | Runtime integrated | Automated checks | Native/manual |
| --- | --- | --- | --- | --- |
| In-app popup and actions | Supported descriptors and existing labels | Yes | Unit and browser | Physical game pending |
| Discovery WebView overlay | Supported descriptors and caption | Yes | Browser and Windows locale smoke | Live game delivery pending |
| Historical notices | Structured and existing typed detail | Yes | Archive regression | Legacy text original |
| Windows/Linux OS notification centre | No existing surface | None | Source audit | Outside current scope |
| Custom native menus and tray | No existing surface | None | Source audit | Outside current scope |
