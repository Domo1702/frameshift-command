# FrameShift 2.0.0 Phase L1 completion report

## 1. Executive summary

L1 implements offline, typed application localization and independent speech-language preferences. SQLite owns desktop language state. React windows share a revision stream and each renders its own translated content. English remains the production language while the five starter translations are available in Preview. Supertonic is the sole FrameShift speech engine.

## 2. Repository and branch status

The work started at `af8c9e1` on `2.0.0`. Three commits landed upstream during validation. A fast-forward to `35d0a49` incorporated them and preserved the uncommitted localization work. The upstream Elite Intel Tactical HUD switch was reconciled with removal of announcement forwarding. HEAD and `origin/2.0.0` have zero commits of divergence as of this report. Phase L0 and L1 documentation remains in the working tree for review. No L1 commit, push, publication or deployment was performed.

## 3. Phase L0 findings incorporated

L1 follows the approved single-catalogue architecture, offline English fallback, additive preference storage and Preview isolation. It reads supported Elite Dangerous language metadata from accepted journal headers. It keeps existing installations on English and lets fresh installations follow their OS. The audited baseline exposed optional Windows and Elite Intel speech. L1 retires those routes and preserves the local Supertonic path and broader Elite Intel tools.

## 4. Architectural decisions

Rust resolves desktop locale state, persists changes and broadcasts snapshots. React handles translation at the presentation boundary. Browser preview simulates preferences with local storage and browser locale. Vite embeds all starter resources. A webview registers English at initialization and each additional locale with i18next on its first switch. Stable and Preview use their separate existing data identities.

## 5. Dependencies added

`package.json` and `package-lock.json` pin `i18next@27.2.4` and `react-i18next@18.0.3`, with transitive `html-parse-stringify@4.0.1`. These packages use MIT licenses. Installation and the production dependency audit succeeded, with zero advisories reported. Development used Node 24.19.0, React 19, TypeScript 5.9, Vite 8 and Tauri 2. Rust activates `Win32_Globalization` on its existing `windows-sys` dependency. [i18next manifest](https://raw.githubusercontent.com/i18next/i18next/v27.2.4/package.json) · [react-i18next manifest](https://raw.githubusercontent.com/i18next/react-i18next/v18.0.3/package.json)

## 6. Files created

- `src-tauri/src/{localization,localization_desktop}.rs`.
- `src/localization/{registry.json,locale-registry.ts,catalogues.ts,i18n.ts,contract.ts,session.ts,preview.ts,formatters.ts,messages.ts,catalogues.test.ts,session.test.ts}` and 42 JSON files in `locales/`.
- `src/components/LanguageSettings.tsx` and `tests/ui/localization.spec.ts`.
- `src/lib/generated/{ApplicationLanguageMode,SpeechLanguageMode,LanguagePreferences,LocalizationSnapshot,LocalizedMessage}.ts`.
- `docs/localization/LOCALIZATION_DEVELOPER_GUIDE.md` and this report.

## 7. Files modified

- `src-tauri/Cargo.toml` and `src-tauri/src/{db,desktop,hud_telemetry,journal,lib,speech_local,speech_windows,voice,voice_core}.rs` wire locale metadata, IPC and the active synthesis path.
- `src/main.tsx`, `src/App.tsx`, `src/components/{Settings,SurfaceTracker,Notifications,VoiceSettings,VoiceLibrary,EliteIntelIntegration}.tsx`, `src/lib/preview-backend.ts`, `src/lib/generated/commands.ts` and `src/test/setup.ts` wire the frontend and typed bridge.
- `tests/elite-intel-server.mjs`, `tests/ui/{elite-intel,sidebar,voice-settings}.spec.ts`, `tests/voice-fixture.mjs` and `scripts/elite-intel-smoke.mjs` update regression fixtures and expectations. Dependency manifests and the documentation in section 35 also changed.

## 8. Localization directory structure

`src/localization/locales/<locale>/<namespace>.json` contains `common`, `navigation`, `settings`, `errors`, `overlay`, `notifications` and `speech`. Future features can register a master JSON in `catalogues.ts`. The registry, runtime, contract, formatter and validation code live together in `src/localization/`.

## 9. Locale registry implementation

`registry.json` registers `en-GB`, `de-DE`, `fr-FR`, `es-ES`, `ru-RU` and `pt-BR`. Each includes native and English names, text direction, OS and journal aliases, catalogue readiness, model language code and FrameShift script support. TypeScript imports the registry and Rust embeds the same file. Each translated webview sets its document language and direction.

## 10. Translation engine implementation

`catalogues.ts`, `i18n.ts` and `src/main.tsx` initialize one translator per webview before rendering. Absent or unusable language bundles fall back to English. Unknown keys and missing interpolation values display a neutral placeholder. The build validates JSON syntax. Development logs are deduplicated and Rust uses its existing tracing. React renders the resources as text, using only bundled catalogue paths.

## 11. Typed translation keys

The `english` object defines i18next's `CustomTypeOptions`. TypeScript checks scoped and namespace-qualified keys. The Rust `LocalizedMessage` enum exports typed arguments through `ts-rs`. `messages.ts` renders the descriptor within the webview. Severity, delivery, event identity and other metadata stay in the existing event payload.

## 12. Language settings

Settings → Language & Voice supports following Elite Dangerous, following the OS and manual selection. It shows the displayed language, catalogue readiness and the independently resolved speech locale. The desktop snapshot distinguishes the preferred and effective UI languages. Formatting follows the effective locale in L1. The existing Voice Announcements section retains local voice, rate, volume, testing and output controls.

## 13. Settings migration

The additive `localization_v1` preference uses version 1 in the existing SQLite `preferences` table. A fresh database follows the OS. An existing database defaults to manual English. Invalid or unknown-version data uses the safe initialization policy. Rust tests re-opened a database and checked persistence of language, voice and notification preferences. Only the main webview can save language settings.

## 14. Elite Dangerous language detection

The existing journal scanner flags accepted headers. The desktop reader checks persisted rows for a supported language in the configured directory. It ignores invalid time stamps, absent or unsupported values and identified 3.x Legacy records. The latest valid language survives invalid and duplicate readings. Changing directories resets the source before scanning. Synthetic journal tests passed. A change in the running game remains a manual acceptance case.

## 15. Operating-system language detection

Windows uses the signed-in user's `GetUserPreferredUILanguages` list. Linux uses `LC_ALL`, `LC_MESSAGES`, `LANG` and the `LANGUAGE` list, with fallback from `C` and `POSIX`. Regional variants such as `de-AT`, `fr-CA` and `pt-PT` resolve to their supported language families. OS preferences are sampled at startup. Rust tests cover normalization and synthetic Linux precedence. A native OS preference change and restart was not exercised. [Windows preferred UI languages API](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getuserpreferreduilanguages)

## 16. Runtime switching

React changes the existing translator and its subscribers update pilot labels in place. The settings route and active section persist across the switch. Tests cover a delayed initialization read, fast writes, newest revision selection, English fallback and independent speech preferences. The locale event carries no gameplay or notification updates.

## 17. Cross-window synchronization

Webviews subscribe to `localization-changed` before reading `get_localization`. They discard stale revisions and clean up listeners at teardown. Playwright opens two browser windows, switches to German, closes and reopens Surface Tracker, then reloads the main window. Windows WebDriver also confirmed synchronization and recreation between two native windows, including synchronization after a journal update and rejection of an overlay write.

## 18. Formatting utilities

`formatters.ts` caches `Intl.NumberFormat` and `Intl.DateTimeFormat`. It handles integers, decimals, ratios, percentages, dates, times, duration, credits, distance, light-years, mass, temperature and speed. Callers supply the original numbers and units. Invalid values give a neutral placeholder. L6 covers speech normalization and pronunciation.

## 19. Supertonic localization foundation

`localization.rs` resolves a separate speech locale and model code. `voice.rs` retains the worker, event identity, priority, expiry and cooldown checks. An unsupported speech language pauses speech and cancels pending or active work. Visual alerts remain eligible. The English path uses `speech_local.rs` and the existing voice library. Windows SAPI continues to play WAV files and route output. Old voice choices remain in storage. Unmapped Windows voice profiles require an explicit Supertonic selection.

## 20. Verified Supertonic language capabilities

The pinned Supertonic 3 INT8 pack is `supertonic-3-int8-sherpa-1.13.8` in `data/voices/supertonic-v1.json`. The model lists `en`, `de`, `fr`, `es`, `ru` and `pt`. Brazilian pronunciation needs listening acceptance. FrameShift L1 provides scripts and dispatch for English. The bundled voice payload passed its existing manifest-integrity test. No model or runtime archive was downloaded or replaced. Audible synthesis was not verified. [Supertonic 3 language list](https://huggingface.co/Supertone/supertonic-3#supported-languages) · [Pinned Sherpa implementation](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/csrc/offline-tts-supertonic-impl.cc)

## 21. Pilot components

The Settings navigation label and title, Language & Voice controls and save error, Surface Tracker heading and accessible label, and hull alert title in notification cards and details demonstrate the migration. The existing operation kind drives the hull title and stored notice fields are preserved. A percentage message and localized sample-count family exercise typed interpolation and plurals.

## 22. Translation coverage

| Locale | Namespaces | JSON message leaves | Readiness |
| --- | ---: | ---: | --- |
| `en-GB` | 7 | 34 | L1 master |
| `de-DE` | 7 | 34 | Incomplete Preview |
| `fr-FR` | 7 | 35 | Incomplete Preview |
| `es-ES` | 7 | 35 | Incomplete Preview |
| `ru-RU` | 7 | 36 | Incomplete Preview |
| `pt-BR` | 7 | 35 | Incomplete Preview |

Leaf counts include plural forms. The five Preview starter catalogues await native-speaker review. Full English extraction and application translation are deferred.

## 23. Translation validation

`catalogues.test.ts` covers registry coverage, JSON syntax, duplicate properties, namespace paths, English-key structure, named variables, empties and CLDR plural families. Preview policy permits missing ordinary keys with English fallback. The Russian renderer was tested with one, few, many and fractional forms. [i18next plural handling](https://www.i18next.com/translation-function/plurals)

## 24. Pseudo-localization

The development URL option `?pseudoLocale=1` expands and accents English. The document language stays `en-GB`. Unit tests cover placeholder and tag preservation. Playwright verifies the expanded Surface Tracker heading and its route. Full native layouts and accessibility review remain outstanding.

## 25. Frontend test results

The reconciled checkout passed **4,511 tests across 122 files** with Vitest. TypeScript and ESLint passed. Prettier confirmed the changed frontend localization sources.

## 26. Rust test results

The Windows Rust desktop library suite passed 431 tests, with 13 intentionally ignored and zero failures. A temporary copy of the portable GNU test harness used the pinned Tauri Common Controls v6 manifest. Rust formatting and desktop type checking succeeded. Strict all-feature Clippy reported existing warnings in untouched logic.

## 27. Integration and regression results

The reconciled browser run passed all **272 cases**, including the notification video and one notification-history test that passed on retry. It used the existing Playwright configuration with a separately managed Vite server. Browser tests cover two-window locale changes, pseudo-localization, local-voice controls and speech availability. The loopback Elite Intel peer covers navigation, context, registration, reconnection, Tactical HUD registration, rejection of arbitrary commands and absence of speech forwarding. The settings assertions now include Language & Voice. An earlier run made concurrent generated-source writes visible to Vite and invalidated some fixture module instances.

## 28. Windows validation

Windows WebDriver against the packaged executable verified fresh OS mode resolving to English on this host, switching to German, synchronizing and reopening Surface Tracker, rejecting overlay preference writes, following French and Russian synthetic journal headers without modifying the source, preserving independent English speech, reporting French speech unavailable, and restoring German and an unrelated preference after a native restart. The page loaded through Tauri's bundled protocol. The existing packaged Elite Intel test passed **11 checks**, including all advertised pages, CSP and WebSocket registration against the test peer, replay and Commander context, native close behavior, preference persistence and unchanged synthetic inputs. The installer and the live game were not run.

## 29. Linux validation

Linux locale precedence was tested in Rust with synthetic inputs. This Windows session has no Linux desktop runner or WSL distribution. Native WebKitGTK behavior, Linux packaging, audio playback and native HUD fonts remain outstanding.

## 30. Build and packaging results

Production Vite and combined Preview Vite builds succeeded. The Windows MSVC Tauri CLI completed `npm exec tauri -- build --features preview --config src-tauri/tauri.preview.conf.json --ci`, including the existing Tactical HUD helper and NSIS packaging. It produced `FrameShift Command Preview_2.0.0-rc.1_x64-setup.exe` (69,047,991 bytes, SHA-256 `c705def3b821dff8587f5c57e4dee4cf0c2e3b19c93184d838dac0d56384d030`). The bundled executable was launched with isolated test data. The compiled Preview also switched languages with the network disabled. The first portable GNU packaging attempt hit the PE automatic export limit. The supported MSVC build required no packaging source changes.

## 31. Performance measurements

The compiled Preview webviews were served by local static hosts on Windows x64, Ryzen 7 7700X, Node 24.19.0 and headless Edge 158. Measurements use seven alternating fresh contexts per build. Main and overlay times end when the navigation landmark and Surface Tracker heading become visible. Heap values are renderer JavaScript estimates.

| Measurement | Unmodified `35d0a49` | Phase L1 |
| --- | ---: | ---: |
| Main window ready | 245.4 ms | 253.0 ms |
| Surface Tracker ready | 200.6 ms | 207.5 ms |
| Main window JavaScript heap | 14,670,751 B | 15,230,069 B |
| Preview main JavaScript chunk | 2,498,313 B | 2,572,666 B |
| Preview main JavaScript chunk, default Node gzip | 563,674 B | 587,863 B |

English-to-German switching took 9.7 ms to the main heading and 11.4 ms to the updated overlay heading. All seven offline switches made zero requests. Existing replay and snapshot-stream regression tests passed. Native RSS, native startup, overlay frame timing, journal-to-overlay latency, telemetry throughput and synthesis performance were not benchmarked. Timing variation and the sample size limit interpretation.

## 32. Known limitations

Only the pilot UI is localized. Production keeps English while Preview tracks incomplete catalogues. English is the implemented speech language. OS preferences are sampled at startup. Native Rust and HUD copy beyond the pilot contract remains outside L1. Invalid bundled JSON is surfaced at build time. Runtime fallback handles unusable resources and unknown keys.

## 33. Outstanding technical decisions

L2 needs extraction conventions for composed strings and data-backed text before larger migrations. Later phases need a native HUD Unicode renderer decision and a release-level formatting policy if independent regional preferences are required. L6 retains multilingual normalization, model throughput and redistribution decisions for the exact voice cast and assets.

## 34. Outstanding manual acceptance

- Run installer and upgrade acceptance on Windows and Linux with representative databases. Confirm native Linux window recreation, keyboard navigation, supported display scaling and screen reader behavior. Windows executable restart and companion-window checks are covered by the automated smoke run.
- Follow a real game language change and confirm the current session, notification history and audio behavior during switches.
- Use the pinned Supertonic assets on a verification host and listen to existing English tests, cancellation and WAV output. Multilingual listening acceptance belongs to L6.
- Arrange native-speaker review of the five starter catalogues and check longer strings on native overlays.

## 35. Documentation created or updated

`docs/localization/` contains the updated [architecture](LOCALIZATION_ARCHITECTURE.md), [language settings](LOCALIZATION_LANGUAGE_SETTINGS.md), [Supertonic architecture](LOCALIZATION_SUPERTONIC_ARCHITECTURE.md), [translation guidelines](LOCALIZATION_TRANSLATION_GUIDELINES.md), [test plan](LOCALIZATION_TEST_PLAN.md), [roadmap](LOCALIZATION_IMPLEMENTATION_ROADMAP.md), [developer guide](LOCALIZATION_DEVELOPER_GUIDE.md) and this report. `ARCHITECTURE.md`, `README.md`, `docs/local-ai-voices.md` and `docs/ELITE-INTEL.md` reflect the applicable desktop architecture and integration scope.

## 36. Phase L2 readiness

The infrastructure is ready for English string extraction once the owner reviews L1. Platform checks, native-speaker review and multilingual synthesis remain outstanding for their rollout gates. L2 extraction was not started.
