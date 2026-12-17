# FrameShift 2.0.0 Phase L6 completion report

## Result

The six speech locales are integrated with the pinned Supertonic 3 INT8 model. Windows x64 generated real audio for 66 scenarios and completed native desktop playback in every locale. The Preview installer built successfully. Linux native execution, listening, and native-speaker review remain open, so L6 acceptance is partial. Phase L7 release validation has yet to begin.

Work is local on branch `2.0.0`, starting from `35d0a49`. The branch and the local `origin/2.0.0` tracking ref were aligned at inspection. L6 builds on the existing uncommitted L0–L5 work, including L5 visual notification descriptors, history and separate overlay presentation. The Preview package target is `2.0.0-rc.1`.

## Architecture, runtime and settings

| Area | Result |
| --- | --- |
| Speech preparation | Native speech descriptors carry the catalogue key and typed arguments across the queue. Dispatch resolves the effective speech locale, formats the utterance and supplies the mapped language to Supertonic. |
| Visual separation | L5 visual descriptors, popup expiry, history, visual sound and event identity stay independent of the speech locale. |
| Model and runtime | Supertonic 3 INT8, pinned Sherpa-ONNX 1.13.8. The original CLI mangled some multibyte Windows input. The verified C API worker passes UTF-8 bytes directly to the pinned engine. |
| Model upgrade and licensing | The original archives, model and 45 voice IDs are retained. Windows provisioning extracts one additional pin-verified upstream DLL. The model weights use OpenRAIL-M. The archive license, Apache-2.0 Sherpa source, ONNX Runtime MIT terms and eSpeak NG obligations are documented. Exact bundled voice-style provenance for public redistribution remains open. |
| Voice compatibility | All 45 styles remained available in the Windows catalog. Real inference tested speaker 0 across six languages. The native profile path used the existing recommended style. Individual style quality and regional accents require review. |
| Locale resolution and independent settings | Match application language follows the effective displayed UI locale. Independent selection survives application-language changes. Both modes use the existing registry and preference authority. |
| Migration and persistence | The existing language, voice-profile and engine preference keys are retained. Playback testing confirmed application locale, independent speech locale and volume after restarting an isolated Preview profile. |
| Eligibility and delivery | Existing module settings, priority, repeat suppression, freshness, deduplication and display behavior continue through the scheduler. A speech-locale change preserves pending gameplay identity and timing and cancels active old-locale work. |
| Test voice and output | Profile and voice-library samples are localized, with explicit support for bounded custom text. The existing Windows WAV playback path reports completion and supports the existing output controls. |
| Failure and recovery | Missing template, invalid term, incompatible audio output, unavailable pack, invalid WAV, timeout and process failure stay in the speech service. Pending visual notices continue through their own rendering pipeline. |

[Supertonic runtime](LOCALIZATION_SUPERTONIC_RUNTIME.md) · [Model compatibility and licensing](LOCALIZATION_SUPERTONIC_MODEL_COMPATIBILITY.md) · [Language settings](LOCALIZATION_LANGUAGE_SETTINGS.md) · [Speech queue](LOCALIZATION_SPEECH_QUEUE.md)

## Speech resources, normalization and terminology

Each locale contains 123 speech leaves with matching arguments. The 49 existing leaves cover the original controlled phrases, their subphrases and test samples. The native Tactical HUD adds 74 headings derived from the existing voice-eligible events.

Credits are typed whole numbers. Body names, minerals and species pass through bounded interpolation. The renderer reuses L3’s EDDI commodity and material data and the canonical exobiology reference. Foreign journal labels only identify a term when the match is unique. The chosen speech locale supplies the localized name where available. Scientific names keep their canonical spelling. Missing aliases and unreviewed pronunciations stay open.

Preparation preserves Unicode letters and embedded decimal separators and handles sentence stops as pauses. Existing English FSD spelling remains and Russian uses a localized drive name in the warning. Phonetic overrides still require listening review. Future spoken measurements such as coordinates, time and fractional distances will need typed formatting if those values become speech inputs.

[Speech pipeline](LOCALIZATION_SPEECH_PIPELINE.md) · [Normalization](LOCALIZATION_SPEECH_NORMALIZATION.md) · [Pronunciation](LOCALIZATION_SPEECH_PRONUNCIATION.md) · [Coverage](LOCALIZATION_SPEECH_COVERAGE.md)

### Language readiness

| Language | Templates | Model code | Windows real inference | Windows real playback | Linguistic review |
| --- | --- | --- | --- | --- | --- |
| British English | 123 | `en` | 11 valid WAVs | Completed | Pending for L6 audio |
| German | 123 | `de` | 11 valid WAVs | Completed | Pending |
| French | 123 | `fr` | 11 valid WAVs | Completed | Pending |
| Spanish | 123 | `es` | 11 valid WAVs | Completed | Pending |
| Russian | 123 | `ru` | 11 valid WAVs | Completed | Pending |
| Brazilian Portuguese | 123 | `pt` | 11 valid WAVs | Completed | Pending |

Playback completion came from the desktop service after calling the actual Windows output path. It verifies software playback completion. Human intelligibility, naturalness and accent have separate acceptance criteria.

### Speech module coverage

| Module | Original catalogue leaves | Active integration | Tested | Remaining |
| --- | ---: | --- | --- | --- |
| General application | 5 previews | Voice test and sample | Windows preview, all locales and custom sample | Automatic lifecycle speech is outside the current producer inventory |
| Mining | 7 | Mining observations and operations | Templates, real WAV, scheduler regressions and synthetic live playback | Live game and terminology review |
| Exploration and exobiology | 13 | Signals, body, sample, analysis and value | Templates, real WAV, scheduler regressions and synthetic live playback | Pronunciation and live game review |
| Combat and ship status | 8 | Combat operations and native HUD alerts | Templates, real WAV, scheduler regressions and synthetic live preemption | Device loss and live game review |
| Navigation | 11 | Route and carrier operations | Templates, real WAV, scheduler regressions and synthetic live playback | Live game review |
| HGE and Powerplay | 4 | HGE confirmed, possible and expiring. Important verified Powerplay | Templates and scheduler regressions | Native scenario breadth |
| Legacy compatibility | 1 | Original hull key retained in the namespace | Rust catalogue contract | — |
| Tactical HUD | 74 | Speech headings for existing eligible categories | Native notification regressions and representative WAV generation | In-game delivery and listening matrix |

[Speech producer inventory](LOCALIZATION_SPEECH_INVENTORY.md)

## Verification

| Check | Result |
| --- | --- |
| Frontend | TypeScript check passed. 123 Vitest files and 4,519 tests passed. |
| Native Rust | 438 passed and 13 ignored in the desktop suite. The real archive import test, run separately, passed. |
| Translation resources | Localization audit passed. English and supplementary resources were checked for key and argument parity. |
| Offline provisioning and synthesis | Windows Preview imported both pinned upstream archives from local files, verified them and synthesized through a local process. Host network was not disconnected. |
| Windows playback, language switching and restart | Real Windows output completed all six profile previews and a Russian voice-library sample. A repeated Portuguese preview was a cache hit. Match mode, independent app-only changes, cancellation on an active locale switch and persistence passed. |
| Existing English | Controlled English phrase tests passed. Real English waveform generation and playback passed. |
| Native gameplay integration | With a synthetic journal in a live scope, a critical Russian hull warning interrupted a navigation line, a duplicate was rejected, a French material label became the Russian commodity name, and a Portuguese exobiology sample kept its scientific name. Disconnecting the journal blocked subsequent gameplay speech. |
| Runtime and output recovery | A pre-L6 Windows pack retained ASCII English playback and showed French speech as unavailable. Importing the original runtime archive restored French while retaining the existing voice-style file. An unavailable output failed explicitly, and restoring default output resumed playback. |
| Queue stress | The desktop suite checks bounded bursts, expiry, context isolation, repeat suppression and high-priority preemption. The L6 locale test checks queue identity, timing and deduplication across switches. |
| Remaining end-to-end coverage | An extended game session, physical audio-device disconnect/reconnect, minimized gameplay, native Linux and the complete scenario matrix remain open. |
| Packaging | Windows x64 Preview NSIS and production frontend builds passed. Linux packaging was unavailable on this host. |

[Acceptance checklist](LOCALIZATION_SPEECH_ACCEPTANCE_TESTS.md) · [Cross-platform plan](LOCALIZATION_CROSS_PLATFORM_PLAN.md)

## Performance and delivery size

The Windows sweep used an AMD Ryzen 7 7700X, speaker 0, two CPU threads, ten flow steps and speed 0.85. Every captured sample was non-silent mono PCM at 44.1 kHz. The renderer and model startup are included in each cold process measurement.

| Measurement | Before L6 | After L6 | Difference |
| --- | ---: | ---: | ---: |
| Cold English process, median of seven matched samples | 1.901 s | 1.895 s | −0.006 s |
| Cold English process, maximum of the same seven | 2.023 s | 2.191 s | +0.168 s |
| Warm cache generation | Existing WAV cache | 0 ms on observed cache hit | No model loaded |
| Generation peak working set during native profile previews | Baseline not sampled | approximately 261–264 MiB | Comparison unavailable |
| Model payload | Original pinned model | Same pinned model | 0 |
| Windows runtime files | Original pinned archive assets | Adds one C API DLL | +4,605,952 bytes on disk |
| Windows NSIS Preview installer | 69,442,339 bytes in L5 | 69,524,521 bytes | +82,182 bytes |

Per-language cold medians were 1.553 s English, 1.873 s German, 1.754 s French, 1.557 s Spanish, 1.811 s Russian and 1.654 s Portuguese. The process tests did not isolate initialization, model load, CPU utilization or time to actual output start. The native cache hit completed playback in 3.593 s including the clip itself. [Per-locale durations and real-time factors](LOCALIZATION_SPEECH_PERFORMANCE.md)

### Platform readiness

| Capability | Windows x64 | Linux |
| --- | --- | --- |
| Runtime initialization and model loading | Verified with real pinned assets | Implemented through the existing CLI. Native check pending |
| Multilingual inference | Six locales, 66 real WAVs | Implemented. Native inference pending |
| Audio playback | Completed in six locales via actual output provider | Existing desktop output path. Playback pending |
| Availability and locale changes | Verified in packaged Preview | Shared logic covered by tests. Native check pending |
| Background operation | Existing native worker retained. Minimized gameplay acceptance pending | Pending |
| Offline operation | Real local archive import and local synthesis verified | Archive handling covered by shared code. Native run pending |
| Error recovery | Runtime-only repair, missing output recovery and queue cancellation verified | Native output recovery pending |
| Packaging | Preview NSIS built | No WSL, Docker or Podman on this Windows host |

## Files and L7 handoff

New backend files are `speech_messages.rs`, `speech_terms.rs` and `speech_supertonic_windows.rs`. Existing Rust localization, voice core, worker, managed library, HUD notification and desktop entry-point code changed. The voice manifest adds the pinned C API DLL. The shared locale registry, speech and settings catalogues, voice-library status, Language & Voice controls, and focused tests changed with the implementation.

This report is accompanied by the new runtime, model compatibility, pipeline, normalization, pronunciation, queue, inventory, coverage, performance and acceptance documents under `docs/localization`. The architecture, language settings, Supertonic architecture, native-speaker review, translation issues, platform, developer, test and roadmap guides record the L6 behavior.

L7 has a working Windows build and an evidence baseline to start from. Native Linux, supported device and package matrices, extended gameplay, linguistic and accent review, and redistribution sign-off remain open.
