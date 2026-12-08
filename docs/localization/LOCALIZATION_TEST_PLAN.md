# Localization test and acceptance plan

L5 verifies archived and active notification descriptors across locale
changes, including identity, expiry and malformed-data fallback. Browser
coverage keeps Navigation and Surface Tracker open while all six locales
change offline. Native caption, game-focus, DPI, VR and Linux acceptance
are tracked separately from browser behavior.
[Phase L5 report](LOCALIZATION_PHASE_L5_REPORT.md)

Phase L4 adds strict semantic coverage checks, real Russian plural output,
locale-aware coordinate formatting, French material selection and search,
and an offline browser switch through six locales.
[Phase L4 execution and remaining checks](LOCALIZATION_PHASE_L4_REPORT.md)

Phase L3 exercises the canonical registry, offline import, localized search,
ambiguous aliases, Unicode behavior, historical fallback and independent
speech arguments. The native suite checks file and observation provenance.
The browser suite changes language across windows while keeping selected
material IDs, calculations and search behavior stable.
[Phase L3 execution and remaining checks](LOCALIZATION_PHASE_L3_REPORT.md)

L2 adds namespace and plural fallback tests, typed presentation guards, an English speech-template assertion and browser shell/Settings pseudo-localization. Run `npm run localization:audit -- --details` for inventory candidates and logical pack coverage. Browser tests intentionally use the complete application path and stable option values. Separate Windows/Linux, audible playback and untranslated residual acceptance from these automated checks. [L2 execution report](LOCALIZATION_PHASE_L2_REPORT.md)

L1 adds automated starter-catalogue, formatting, session and browser tests and Rust locale-resolution, journal and contract tests. See [the L1 report](LOCALIZATION_PHASE_L1_REPORT.md) for executed results. Later sections remain acceptance gates for expanded rollout. Use synthetic journals and isolated databases, app-data roots and Preview identities. Cover current English behavior before introducing translation and run the project's Rust, TypeScript, Playwright and native acceptance entry points for the changed surfaces. Read `CODING_STANDARD.md`, `docs/SMOKE-TESTS.md`, `tests/ui/`, `src-tauri/src/voice_tests.rs` and `scripts/voice-announcements-smoke.mjs` for current conventions.

## Automated coverage

| Area | Cases and assertions |
| --- | --- |
| Locale resolution | Six manual locales, alternate case/tags, unknown or invalid saved mode, both header event spellings, unsupported or absent language, delayed/duplicate headers, recycled journal, reordered history, Live/Legacy, replay, game unavailable, OS fallback then English, manual precedence and language changes. Pin OS resolvers with synthetic Windows/POSIX inputs. |
| Persistence | Upgrade from missing/old/malformed preference, unknown next version, stale concurrent commands, failure rollback, restart and separate Preview/stable stores. Existing settings, voice choices, history scope and DB consistency survive. |
| Resource behavior | Every key can use bundled English fallback, invalid/missing packs produce bounded status, six-language offline boot, placeholder integrity, plural categories, intended Unicode NFC round trips and schema parity between React and Rust. Test a rapid A→B→C swap with delayed resources and repeat real startup to check first-paint language. |
| Formatting | Explicit time zones, replay UTC, locale date/time/decimal/group/thousands, negative and large credit values, rounding and ratios; machine exports unchanged. Plurals for 0/1/2/5/11/21/22/25/million/fractions; confirm range and unit semantics. |
| Terminology | Known IDs, verified/mismatched/unknown journal provenance, no configured game, alt names, accent and script differences, collisions, unknown entity, exact-ID priority and canonical filtering/storage. |
| Webview, IPC and layout | Main + every overlay initially open, newly open after switch, hidden/recreated, out-of-order revisions and stale bridge response. Check root language, accessible labels, actions, dialogs and overlay title. Assert no duplicate query resets or telemetry subscriptions. Use Playwright with fixtures and native receipt scripts for packaged app. |
| Notifications | Compare eligibility/severity/channel/duration/coalescing/priority and TTL across locales. Keep seen keys, cooldown and history state through a switch. Read original legacy records and new keyed records; verify actions, dismissed/read/filter state and older-application compatibility. Assert switching produces zero new receives, desktop delivery, beeps or utterances. |
| Supertonic scheduler and output | Feed one synthetic accepted event through a fake worker and verify one spoken intent across all webviews. Test six code mappings, match/manual modes, voice profiles, samples, expiry, priority/preemption, cancellation, stale context, no historical replay, bounded dedup, language-switch pending/active rules and shutdown. Simulate pack, runtime, missing template/language, malformed input, synthesis timeout/error and audio device/playback failures. Verify visual path still works. Assert no Elite Intel or Windows synthesis calls. |
| Business regressions | Use identical replay/journal fixtures before/after and compare mined cargo/percent/yield, exploration valuation, exobiology samples/payout, combat facts/risk, engineering material/recipes, trade pricing/routes, telemetry, clock, read-only ingestion, projections, SQLite integrity and all non-speech Elite Intel protocol behaviors. |

## Native manual acceptance

- Test on Windows WebView2 across stable/Preview isolation and the supported minimum `560 × 600`, mixed DPI from 100% to 200%, 1080p/1440p/4K, ultrawide and multi-monitor. Check fullscreen/windowed and overlay input behavior. Inspect NSIS languages and offline WebView2 prerequisite handling, non-ASCII paths, upgrades and clean uninstall.
- Test Linux x64 package targets `deb`, `rpm` and AppImage on chosen supported hosts, with WebKitGTK, X11 and the existing XWayland path where applicable. Confirm install, startup, process locale, fonts, Unicode native HUD, window positioning, desktop notification service behavior if in scope, permissions and player fallback. Record the distro, session, libraries, DPI and native/VR limitations.
- On both systems, run the exact pinned voice pack, offline import, and all six languages with one default voice plus selected alternatives. Test install/verify, missing executable or dependencies, corrupt model, multiple windows, minimized delivery, stop, shutdown and queue cleanup. Main window close exits the audited app, so verify this lifecycle and confirm there is no orphan child. Re-test post-exit delivery only if separately approved.
- Run profiling across supported settings. Collect cold/warm generation P50/P95, playback start, Stop latency, process/app/HUD peak working set and CPU, cache hits, audio glitches, frame time and journal-to-overlay latency against the same fixture without locale swaps. Use comparable hardware and load, record model revision and selected voices, and approve thresholds from measurements before gating release. Preserve current queue/time bounds. Use existing worker metrics and external process telemetry where available.
- Run pseudo locales and six actual UI packs on native installations. Capture clipped UI/HUD text and use real accent/Cyrillic names, readable values and correct dismissal/actions. Test VR via the actual compositor if in the supported build. Include keyboard, screen reader and visible focus checks for language selection, dialogs and overlays where applicable.

## Native-speaker review

Each of the five translated packs needs in-context review of navigation, errors, onboarding, market filters, Engineering, Powerplay, critical combat/mining alerts, exobiology confidence, HUD short forms and help. Compare terminology with the corresponding current Elite UI and journal where available. Listen to English (UK), German, French, Spanish (Spain), Russian and Brazilian Portuguese speech on the pinned model. Include voice styles, numbers, abbreviations, proper names, decimal and coordinate speech, rate changes and evidence wording. Record pass/fail by locale+surface and model ID. Document pronunciation gaps without claiming region-specific model controls. Critical warnings and uncertain terminology require an independent second review.

L7 acceptance requires completed automated, native and language-review evidence with a fixture/commit reference, no gameplay regression and known platform limits recorded. See the [roadmap](LOCALIZATION_IMPLEMENTATION_ROADMAP.md).

## L6 native speech tests

Run the Rust desktop suite, the frontend checks and the localization audit, then follow the [native speech acceptance checklist](LOCALIZATION_SPEECH_ACCEPTANCE_TESTS.md). Record the real archive import, process generation, output completion and human review independently.

## L7 evidence

Phase L7 exercises all 36 independent UI and speech combinations in Playwright and the Rust resolver. The browser test blocks browser network requests after startup and checks both open overlays. The Rust suite exercises the resolver with the Preview gate enabled and disabled. [L7 evidence](LOCALIZATION_PHASE_L7_REPORT.md)
