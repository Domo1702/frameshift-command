# Supertonic multilingual speech

## L6 implementation

The active implementation carries typed jobs through the existing scheduler. The speech worker renders the effective locale at dispatch and uses the pinned Supertonic 3 INT8 model. Windows uses the pinned C API and a UTF-8 request because the original CLI mangles some multibyte input. Linux uses the existing CLI with the selected model language code. Read the [speech pipeline](LOCALIZATION_SPEECH_PIPELINE.md), [runtime](LOCALIZATION_SUPERTONIC_RUNTIME.md) and [L6 acceptance evidence](LOCALIZATION_PHASE_L6_REPORT.md).

## Historical decisions through L5

## L5 visual notification handoff

New visual descriptors preserve the source text and stable event fields
that the existing English queue and eligibility gates use. The visual
descriptor applies only when rendering. Notification repaints preserve
expiry and do not enqueue sound or speech. L6 still needs typed speech
dispatch, terminology and spoken formatting, model playback and listening
verification for the supported languages.
[L5 notification architecture](LOCALIZATION_NOTIFICATION_ARCHITECTURE.md)

## L4 speech catalogue

The five supplementary speech resources cover the English semantic
templates. Editors checked the display and spoken variants separately and
kept interpolation arguments for real gameplay values. Executable
announcements continue through the existing English Supertonic worker.
The model pack, locale capability gate, playback routes, timing and queue
ownership follow the existing contract. L6 handles synthesis and audible
pronunciation checks. [L4 language packs](LOCALIZATION_LANGUAGE_PACKS.md)

## L3 terminology handoff

The pure terminology resolver can render an entity from a canonical
category and ID using the selected speech locale. It shares the verified-name
policy with the UI and requires matching provenance for journal overrides.
The Rust English Supertonic worker and its queue continue to use the existing
speech templates. L6 can wire typed entity arguments into native rendering
and verify pronunciation and inflection in the actual model.
[Terminology architecture](LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md)

## Audited upstream baseline

At audited commit `af8c9e1`, the selected pack is **Supertonic 3 INT8**, `supertonic-3-int8-sherpa-1.13.8`. `data/voices/supertonic-v1.json` pins the May 11, 2026 Sherpa model conversion and Sherpa-ONNX v1.13.8 Windows/Linux x64 runtime archives, with size and SHA-256 for archives and installed files. `voice_library.rs` embeds the manifest and the staged `voice.bin`, and the repository blob matches the manifest hash. The default local folders checked contained a prior-generation managed pack on stable and no Supertonic metadata in the default Preview folder. An optional custom voice root or a different host's installed assets cannot be inferred. No voice installation, asset update, packaged synthesis or listening test was performed.

Supertone lists the six model codes and Sherpa documents language selection for the same INT8 archive. The FrameShift wrapper still uses `SCRIPT_LANGUAGE = "en"` for its built-in scripts, CLI language and cache key. The model supports all six target language codes and is the appropriate baseline. The application cannot be described as delivering multilingual speech yet. Upstream documents generic English and Portuguese, so UK and Brazilian pronunciation quality requires listening acceptance. [Supertone model card](https://huggingface.co/Supertone/supertonic-3#supported-languages) · [Sherpa Supertonic 3 conversion and language examples](https://k2-fsa.github.io/sherpa/onnx/tts/supertonic.html) · [Pinned Sherpa release](https://github.com/k2-fsa/sherpa-onnx/releases/tag/v1.13.8)

| FrameShift locale | Supertonic `--lang` |
| --- | --- |
| `en-GB` | `en` |
| `de-DE` | `de` |
| `fr-FR` | `fr` |
| `es-ES` | `es` |
| `ru-RU` | `ru` |
| `pt-BR` | `pt` |

| Concern | Current source and behavior |
| --- | --- |
| Installation and integrity | `voice_library_desktop.rs` resolves the usual Tauri data root or configured root and persists `voice_library_v1`. The library installs to the pack folder with `runtime/` and `model/`, checks pinned archives and files, rejects unsafe archives, supports cancellable offline import, and stages before renaming. The application embeds the voice-style payload and packages the model license. The voice library writes attribution when installing the full assets by explicit download/import. The manifest totals 153,580,177 bytes of download on Windows and 156,931,109 on Linux. Installed files total 167,779,782 and 176,684,855 bytes respectively, excluding notices and cache. |
| Runtime | `speech_local.rs` runs one Sherpa CLI subprocess per uncached utterance, using local CPU ONNX Runtime. The model uses duration predictor, text encoder, vector estimator, vocoder, `tts.json`, Unicode indexer and voice styles. Windows uses an EXE and ONNX DLLs. Linux stages an executable and `libonnxruntime.so` together under `runtime/`. The inspected launch code does not set a library-path override, so verify library resolution in the packaged environment. The pack requires no installed Python, GPU or translation service. |
| Voices, speed and output | `voice_library.rs` registers 45 ordered local styles, with defaults Draven/M5 (rate +3 for HGE, Mining and Other) and Emma (Exobiology), and keeps compatible legacy voice mappings. `voice_core.rs` resolves profiles and combines master/category controls. Local inference uses ten flow steps and base pace 0.85 scaled by rate. Windows SAPI currently handles generated WAV playback and can also synthesize via Windows voices. Linux plays WAV via `pw-play`, `paplay` or `aplay` in that order. ALSA fallback has no volume control. |
| Queue, eligibility and cancellation | `voice.rs` starts one Rust-owned worker. `voice_core.rs` owns six-slot queue, 20 s freshness, 25 s maximum play window, 1.5 s category spacing and priority/expiry/dedup. The worker cancels incompatible context, Stop, interrupted tasks and shutdown, and preserves replay isolation. Restart begins with an empty queue. Separate child-process and temporary WAV cleanup paths exist; verify them after migration. |
| Performance and failure paths | Default 2 CPU threads (1–4), 128 MiB cache (up to 512 MiB), and 10 s generation timeout (3–15 s). Cache includes pack, voice, language, text, rate, threads and PCM/boost version. Worker reports generation elapsed, cache hit and sampled Windows peak working set. Model sessions are cold on cache misses. No per-language or platform CPU/RSS/latency baseline was reproduced. Older metrics in the historical appendix of `docs/local-ai-voices.md` describe the prior engine. |
| Current integration discrepancy | `speech_elite_intel.rs`, `voice.rs`, `speech_local.rs`, `speech_windows.rs`, `EliteIntelIntegration.tsx` and `VoiceSettings.tsx` expose optional Elite Intel speech and Windows synthesis/fallback in this commit. `docs/ELITE-INTEL.md` also documents different HUD speech eligibility for remote and local routes. These paths must be retired for FrameShift-generated announcements during the localization implementation. |

L1 makes Supertonic the sole synthesis path. The current module and voice pack generate English speech, with the single worker and existing deadlines, context, cooldown, deduplication and preview behavior. Windows SAPI is retained for WAV playback and output choice. Windows synthesis, remote Elite Intel utterance forwarding and their settings controls are disconnected from production. Existing Elite Intel page, route, build and HGE tools continue through the existing socket. The application preserves old profile values for compatibility, but an unmapped Windows voice requires an explicit Supertonic selection.

### L1 design and original L6 plan

```text
Accepted gameplay event
  → Existing Rust eligibility, priority, cooldown and deduplication
  → Typed speech intent keyed by event and semantic message ID
  → Localized speech template + pronunciation/number formatting
  → Existing local Supertonic worker (locale code, voice ID, rate)
  → Existing platform WAV playback
```

In L1, locale choices are independent and all six model codes are known. Only the current English script language is operational. A change to an unsupported speech locale cancels active local work and drops pending English jobs, without clearing alert identity. L6 will carry category, event/context identity, key, typed arguments, due/expiry and priority through the queue. Resolve each job with the currently committed locale revision at dispatch. On a speech-locale change, cancel any active old-language generation/playback, keep queued eligible events with their original identity/timing, render them in the new locale, and never retry already-started events. Independent app-locale changes leave explicit speech selections alone. Preserve the cap and dedup ledger across switches. Make preview/test voice an explicit worker action, scoped to user intent. Multiple windows do not enqueue from locale listeners. If an old title is used as a rule input, migrate it to an equivalent tested stable ID before localizing titles.

Use separate `speech.json` templates for whole utterances. Normalize NFC and process localized numbers, percentages, decimal fractions, signed coordinates, distances/units, light-years, credits, times and remaining counts before speech. Inferred body/system names are user or game data, and stay canonical outside the speech layer. Apply optional verified aliases for Elite abbreviations, ship/module/material/species names and locally ambiguous names. Preserve distinction between possibility and confirmation in warnings. For mixed-language names, preserve recognizable text or apply reviewed phonetic spelling as plain text in a local pronunciation dictionary. Use bounded input by characters and bytes, preserve time and decimal separators out of punctuation replacement, and retain natural pauses. Current `spoken_text` replaces periods with commas, which requires locale-specific regression testing before using translated decimals or abbreviations. No SSML, phoneme input or guaranteed dialect control is established for the pinned CLI. [Pinned Supertonic implementation](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/csrc/offline-tts-supertonic-impl.cc)

### Expected failure and performance behavior

| Failure | Proposed response |
| --- | --- |
| Absent/corrupt pack or missing runtime | Publish localized status with verify, import or install actions. Skip affected speech while visual delivery and telemetry continue. Reverify on explicit retry or asset change. |
| Unsupported language or missing speech template | Keep the locale preference and show unavailable/incomplete speech status. Skip the utterance as needed. English is the application fallback. Automatic cross-language speech fallback would produce a different language from the selected one. |
| Invalid input or argument mismatch | Drop the unsafe utterance after validation. Show a short localized status where useful and rate-limit structured diagnostics. Avoid writing full phrases or personal data into diagnostic logs. |
| Inference timeout, generation or playback error | Abort/clean the child and conflicting WAV, mark the result once, keep the UI responsive and retain bounded queue behavior. Rate-limit repeated per-cause failures and retry when the user requests or the recovery condition changes. No remote or alternative synthesis provider. |
| Missing playback dependency or output | Leave speech unavailable with actionable platform status. Retain the selected output or established default-output behavior for the platform. |

Resolve resources off the UI and avoid model loading during the journal watcher hot path. Keep one worker and at most one inference process, reuse the bounded locale-aware WAV cache, and keep deadlines shorter than announcement usefulness. Check CPU use, peak RSS, cold/warm P50/P95 generation, playback start, Stop latency and HUD/game frame time on Windows and Linux. Consider a persistent single session only if repeated startup dominates measured latency and the pinned runtime interface, cancellation, memory budget and redistribution terms support it. Changing language through the CLI should require no restart or pack replacement.

## Distribution and licensing

The voice-style provenance decision remains open even though `data/voices/ATTRIBUTION.txt` describes the Elite Intel styles as covered by OpenRAIL-M. Confirm redistribution rights and downstream terms for the exact shipped voice cast, quantized model conversion and notices, including use restrictions and license copy required for model derivatives. Upstream sample code is MIT. Sherpa source is Apache-2.0, ONNX Runtime is MIT, and the runner includes eSpeak NG phonemization under GPL terms even though this model does not use it. Treat each component and notice/source requirement independently. Approval is required before bundling downloadable runtime/model archives. Keep optional archive import workable for offline installs. [Supertone model license](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE) · [Sherpa pinned source](https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8) · [ONNX Runtime license](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) · [eSpeak NG license](https://github.com/espeak-ng/espeak-ng/blob/master/COPYING)
