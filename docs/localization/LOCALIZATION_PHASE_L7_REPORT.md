# FrameShift 2.0.0 Phase L7 acceptance report

## Verdict

**BLOCKED for production readiness.** The Windows Preview passed the six-language selection, inference and playback checks. An isolated profile passed an old-to-new executable upgrade and SQLite integrity checks. Linux native acceptance, installer lifecycle testing, physical overlay and audio-device testing, native-speaker review and long-duration stability remain open. [Release gate decisions](LOCALIZATION_RELEASE_READINESS.md)

## Baseline and environments

| Item | Observed baseline |
| --- | --- |
| Source | `2.0.0` at `35d0a49`. Local upstream tracking was 0 ahead and 0 behind. The starting working tree had 164 modified and 23 untracked status entries, with untracked directories grouped. L0–L6 changes were preserved. |
| Versions | Preview 2.0.0-rc.1, production configuration 1.0.1. Node 24.19.0, npm 11.17.0, React 19.3.0, TypeScript 5.9.3, Vite 8.3.4, i18next 27.2.4, Playwright 1.64.0, Rust/Cargo 1.99.0, Tauri 2.12.3 and CLI 2.12.2. |
| Resources | Six bundled UI and speech locales. EDDI terminology subset 1.0.0. Supertonic 3 INT8 and Sherpa-ONNX 1.13.8 remain pinned. |
| Native Windows | Windows 11 26H2 build 26300.9974, x64, WebView2 with matching Edge WebDriver 158. AMD Ryzen 7 7700X reference host. Tests used temporary Preview data and WebView folders, synthetic journal input and selected Windows audio output. |
| Native Linux | WSL, Docker, Podman and another usable Linux desktop were unavailable. Earlier Ubuntu runner artifacts identify a different source tree. No workflow was dispatched for the local working tree. |
| Distribution | Windows NSIS x64 and Linux DEB, RPM and AppImage x86-64 build targets. The existing stable, development, Preview and public distribution roles remain in use. |

[Platform support matrix](LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) · [L6 model and speech evidence](LOCALIZATION_PHASE_L6_REPORT.md)

## Corrections and regression coverage

1. The browser locale resolver now rejects malformed tags before language lookup. Supported underscore aliases resolve through the existing registry.
2. The speech cache now verifies PCM16 mono format, RIFF and data extents, sample rate and frame alignment. The Windows test truncated a real cached WAV, replayed it and observed a fresh render followed by a successful cache hit.
3. The native Russian review exposed English dashboard placeholders. Rank, missing telemetry, body counts, Customize and equipment labels use the bundled resources. System body counts remain numeric until display.
4. The CLI builder derives its model directory from the verified pack and passes strict Clippy. Runtime arguments remain the same.
5. The existing Rust and Playwright locale tests cover all 36 independent UI and speech pairs. Rust also checks the production Preview gate. The type-checked catalogue test covers malformed locale input and the voice unit test exercises incomplete WAVs.

Changed code is in `src/localization/locale-registry.ts`, `src/lib/console-details.ts`, `src/components/CurrentShipBanner.tsx`, `src/components/ConsoleSystem.tsx`, `src-tauri/src/localization.rs` and `src-tauri/src/speech_local.rs`. All six commander and dashboard packs and their focused tests were updated. The phase report, platform matrix, defect register, gate decisions, troubleshooting and L8 preparation use separate pages. Existing coverage, review, platform, test and roadmap guides link to those pages.

## Interface, journal and notification acceptance

- The Windows Preview resolved all 36 combinations through the real locale commands and voice status. It rendered localized navigation labels and synchronized open overlay webviews. Independent speech remained German while the journal changed from French to Russian. The journal path contained French accents, Cyrillic and spaces, and all fixture bytes were preserved.
- An invalid application locale was rejected. An unsupported journal header preserved the last valid choice. Manual preferences persisted after restarting the extracted Preview. Shared automated resolver tests cover fallback and alias cases for Windows and Linux inputs. A repeated-switch probe applied 201 revisions over 75.4 seconds, with an empty speech queue and the latest expected UI and speech locales at each observation. It is a functional stress sample.
- The browser fixture checks French material names, localized and canonical search, stable material IDs and the same trade result after switching. The native Windows screenshot review identified the dashboard issues listed above. Scope for layout evidence is a reference display and tested browser viewports. Screen-reader use, physical scaling, ultrawide/multi-monitor behavior and the full module-by-locale review are still open.
- Notification history and visual overlay checks use synthetic browser and Rust fixtures. Windows native WebView overlay localization and popup rules have earlier L5 evidence. The system notification centre and a FrameShift system tray are outside the current notification path. Real game foreground behavior and native Linux overlays remain open.

### Language acceptance

| Locale | Windows desktop | Windows overlay | Notifications | Real Windows inference | Windows playback | Linguistic review |
| --- | --- | --- | --- | --- | --- | --- |
| en-GB | Shell and controls | Synchronized WebView | Browser fixture coverage | Verified | Completed | Pending speech listening review |
| de-DE | Shell and controls | Synchronized WebView | Locale and copy checks | Verified | Completed | Pending |
| fr-FR | Shell and controls | Synchronized WebView | Locale and copy checks | Verified | Completed | Pending |
| es-ES | Shell and controls | Synchronized WebView | Locale and copy checks | Verified | Completed | Pending |
| ru-RU | Shell, controls and dashboard screenshot | Synchronized WebView and screenshot | Locale and copy checks | Verified | Completed | Pending |
| pt-BR | Shell and controls | Synchronized WebView | Locale and copy checks | Verified | Completed | Pending |

Linux native results are BLOCKED for every locale. English remains available in the production interface. The other five interface translations remain Preview-only while review is pending. [Translation coverage](LOCALIZATION_TRANSLATION_COVERAGE.md)

## Supertonic, offline operation and recovery

The Windows app installed the original pinned archives from local files into an isolated folder containing accented and Cyrillic characters. The six default voice previews completed through the real Windows audio path. The app exposed 45 voice styles and nine output choices on this run. The test exercised the default output and verified generation and output completion, language switch cancellation, sample playback, independent UI and speech choices, a regenerated cache file and settings after restart. L6 supplies the 66-utterance inference corpus and earlier runtime-only repair and device-selection recovery evidence.

The Linux archive and both extracted runtime files matched the pinned SHA-256 and length values. The ELF depends on `libonnxruntime.so` and names `$ORIGIN` first in its loader search path. The pinned app layout places that library beside the CLI. This is static compatibility evidence. Linux loader execution, default output and PipeWire/PulseAudio/ALSA playback still need a native system.

Browser language switching was exercised with the browser context offline after startup. Windows voice provisioning used local archives and speech ran through the local model. This Windows run kept host networking available. A full network-isolated install, first start, restart, journal, overlays and audio exercise remains pending. [Troubleshooting](LOCALIZATION_TROUBLESHOOTING.md) · [Speech acceptance procedure](LOCALIZATION_SPEECH_ACCEPTANCE_TESTS.md)

## Installation, data and recovery

| Scenario | Windows | Linux | Data result |
| --- | --- | --- | --- |
| Clean install | Extracted NSIS payload boots under fresh Preview data. Installer registration NOT TESTED | BLOCKED | No old data |
| Existing Preview upgrade | Extracted 1.0.1-preview.7 to 2.0.0-rc.1 | BLOCKED | 11 journal records, one checkpoint, selected commander, credits, materials, ships, missions, engineering records and fixture preference preserved |
| Restart after update | Passed with saved locale, voice and volume | BLOCKED | Data and settings preserved |
| Backup validation | Native export and SQLite integrity check passed | BLOCKED | Backup readable and valid |
| Same-version reinstall, uninstallation and reinstall | NOT TESTED | BLOCKED | Test with a disposable installer account or VM |
| Interrupted migration and restore | Rust recovery fixtures only | BLOCKED for native installer scenarios | Complete installer interruption and recovery testing |
| Offline after provisioning | Local archive import, speech and browser network isolation tested | BLOCKED | Complete isolated native network scenario pending |

The upgrade probe ran actual Preview executables in order over a disposable SQLite database. It verified original journal bytes, ledger equality, English defaults for an existing profile and backup integrity. It did not exercise the NSIS registry or shortcut paths, real keyring entries or a Windows account update.

## Security and integrity

Locale resolution stays within the registry. The six catalogues load from bundled data, and the resource audit checks duplicate keys, UTF-8, required values, interpolation and plural families. Typed notification copy stays in the renderer. The existing pack checks bound archive paths, reject links and pin file hashes. The added WAV checks reject inconsistent lengths before using cached audio. The code review found no new provider, credentials path, executable translation, HTML injection, production update change or Elite Intel speech route in this phase.

The npm audit found zero vulnerabilities at the time of the run. The cached RustSec audit found zero listed vulnerabilities for the lockfile, five maintenance warnings and one soundness warning. Release signing, redistribution and platform-specific security acceptance remain open.

## Performance and stability

| Measurement | L6 or early L7 baseline | Windows L7 | Linux L7 |
| --- | --- | --- | --- |
| First extracted Preview launch | 1,598 ms in the initial WebDriver run | 1,143 ms for the final payload, including driver connection, WebView and shell startup | BLOCKED |
| Launch and restart on upgrade profile | Comparable isolated run unavailable | 824–955 ms across three launches | BLOCKED |
| Language switching | Initial 36-pair loop sampled | 64 ms median and 83 ms p95 over 36 queries, including the locale write, speech status and DOM assertions | BLOCKED |
| Overlay render and notification dispatch | L5 had focused receipts | No comparable frame or dispatch benchmark ran | BLOCKED |
| Cold Supertonic preview generation | 1.252–1.440 s in six L6 Preview clips | 1.367–3.314 s across six L7 clips, with concurrent QA work | BLOCKED |
| Warm cache generation | 0 ms | 0 ms, 3.620 s including playback | BLOCKED |
| Generation peak working set | About 261–264 MiB across L6 profile previews | About 260–265 MiB across six L7 previews | BLOCKED |
| Model initialization and time to playback onset | No separate instrumentation | Timing includes process startup and generation. Playback completion took 4.392–7.466 s | BLOCKED |
| Idle and event-heavy CPU, app RSS, threads and soak | Earlier HUD-only soak used a different tree | Long mixed workload remains open | BLOCKED |
| Package and disk size | L6 NSIS 69,524,521 bytes | NSIS 69,522,568 bytes. Extracted payload 90,610,479 bytes, excluding the separately provisioned model and user data | BLOCKED |

The native Preview cold timings were collected while browser and build checks were active. A separate paired run alternated the L6 and final L7 binaries with identical inputs, model, voice 0, two CPU threads, ten flow steps and speed 0.85. It validated 36 cold WAVs, three per locale and build. The median was 1,309.5 ms for L6 and 1,321.5 ms for L7. These timings include process startup and model initialization.

| Locale | L6 median | L7 median | L7 clip duration | L7 real-time factor |
| --- | ---: | ---: | ---: | ---: |
| en-GB | 1,216 ms | 1,195 ms | 3.33 s | 0.36 |
| de-DE | 1,302 ms | 1,296 ms | 3.44 s | 0.38 |
| fr-FR | 1,331 ms | 1,333 ms | 4.11 s | 0.32 |
| es-ES | 1,503 ms | 1,506 ms | 4.81 s | 0.31 |
| ru-RU | 1,308 ms | 1,308 ms | 3.78 s | 0.35 |
| pt-BR | 1,312 ms | 1,332 ms | 4.17 s | 0.32 |

## Test and evidence index

| Command or suite | Result |
| --- | --- |
| `npm run check` and `npm run lint` | Passed |
| `npm run localization:audit` and `npm run terminology:coverage` | Passed |
| `npm exec -- vitest run --maxWorkers 3` | 4,520 passed across 123 files. The initial concurrent run passed 4,517 and timed out twice in Engineering Workbench. All three of that file's tests passed in isolation and the full repeat. |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml --features preview --lib` | 440 passed and 13 ignored, versus 438 passed and 13 ignored at the start |
| `cargo clippy --locked --manifest-path src-tauri/Cargo.toml --features preview --lib -- -D warnings` | Passed after simplifying the Supertonic CLI builder |
| `npm run format:check` | Baseline flagged 415 files. Changed files checked separately. |
| `npm run test:ui` | Fresh-server full run reported 275 passes and one Explorer 1366×768 timeout. The isolated Explorer test passed all three repeats. Every notification test passed on the clean server. The first run passed 267 and had nine failures after the running Vite server saw source edits. |
| `npm run build` and Tauri Preview NSIS build | Passed on Windows |
| Native Windows | Language matrix, archive import, all six speech previews, corrupted cache recovery, extracted application upgrade and SQLite integrity passed |
| Native Linux | BLOCKED. Static verification was possible for the pinned Linux runtime archive. |

The final installer is `.tools/preview/delivery/Localization-L7/FrameShift Command Preview_2.0.0-rc.1_x64-setup.exe`. Its SHA-256 is `38c8f3fbadb01d9dea896966fcaedd83a2ae5540a291972d3eee4cfe1010fa1e` and Windows reports it as unsigned. Its extracted application and resource folder were checked directly. The Preview updater remains disabled.

Local test receipts, screenshots and scripts are under `%TEMP%/frameshift-l7`. Start with `native-delivery.json`, `native-upgrade.json`, `native-playback-final.json`, `native-matrix-final.json`, `paired-inference.json`, `clean-browser.log`, `explorer-repeat.log` and `windows-delivery.log`. The native matrix refers to the Russian main and Surface Tracker screenshots. Phase L8 readiness consists of the [maintenance handoff](LOCALIZATION_PHASE_L8_PREPARATION.md). The [remaining release gates](LOCALIZATION_RELEASE_READINESS.md) still apply.
