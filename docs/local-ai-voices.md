# Local AI Voice Library — Supertonic 3

Since 2.0.0 the voice library installs **Supertonic 3** voices instead of Kokoro, on Windows and Linux. The 45 voices are Elite Intel's cast: the same names and the same voice styles (`voice.bin`), so a voice is the same speaker in both applications. Supertonic speaks every language the game supports, which Kokoro could not. FrameShift's own scripts are still English only; `SCRIPT_LANGUAGE` in `src-tauri/src/voice_core.rs` is the seam for localisation.

When **Speak through Elite Intel** is on and Elite Intel is connected, announcements are spoken by Elite Intel in the ship's voice and this library is not used. It is the local fallback.

## Install

1. Open **Settings → Voice Announcements**. On Linux, which has no system voices, that page shows only the voice engine install until the voices are installed; the voice settings appear once it is installed. On Windows the settings stay available with the Windows voices, and the install is under **Voice Library** and **Speech Engines**. Select **Download & install Supertonic**. Windows downloads 153,580,177 bytes (the sherpa-onnx v1.13.8 Windows runtime and the model); Linux downloads 156,931,109 bytes. Installed, the pack occupies 167,779,782 bytes on Windows and 176,684,855 bytes on Linux, plus the bounded audio cache.
2. Alternatively, import the two original archives: the runtime for your platform (`sherpa-onnx-v1.13.8-win-x64-shared-MT-Release.tar.bz2` or `sherpa-onnx-v1.13.8-linux-x64-shared.tar.bz2`) and `sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`. Sizes, archive SHA-256 and every extracted file must match `data/voices/supertonic-v1.json`.
3. The model archive's own `voice.bin` is never extracted. FrameShift writes Elite Intel's `voice.bin`, which it ships, and checks it against the manifest like every other file.
4. Installing Supertonic removes the Kokoro pack it replaces (`kokoro-1.0-int8-sherpa-1.12.38`, about 183 MiB) from the voice storage folder, because no 2.0.0 build can use it. If that folder holds anything FrameShift did not put there, or a link, it is kept and can be deleted by hand.

## Voices and saved choices

Voice ids are `supertonic:` plus Elite Intel's stored name, for example `supertonic:GEORGE` (George) or `supertonic:F1` (Astra). The sid order is the order of `voice.bin` and is fixed by a test. A new install speaks with Draven (`supertonic:M5`) at rate +3 for HGE, Mining and Other, and Emma at rate 0 for Exobiology. A category left on automatic also picks Draven or Emma when installed. Until the voices are installed, a category still on its default voice and rate speaks as automatic at rate 0, without a warning (on Windows a system voice); a voice or rate the commander chose keeps the "requested voice unavailable" warning.

A voice saved under Kokoro loads as the Supertonic voice of the same name: `kokoro:bm_george` becomes `supertonic:GEORGE`. A Kokoro voice with no Supertonic twin (`am_santa`) becomes the default voice for its category.

## Engine

One `sherpa-onnx-offline-tts` process generates each phrase with Elite Intel's settings (10 flow steps, base pace 0.85, scaled by the master and profile rates) and exits; no model stays loaded. On Windows the audio plays through SAPI on the chosen output, and a failed generation can fall back to a Windows system voice. Linux has no system voices: audio plays on the default output through `pw-play`, then `paplay`, then `aplay`, whichever is installed first. `aplay` ignores the volume setting. The stream is called **FrameShift Command** with the media role `Assistant`, so PipeWire remembers its volume separately; `pw-play`'s default role is `Music`, whose remembered volume FrameShift would otherwise inherit. Generated audio gets Elite Intel's Supertonic boost (+60%, with a soft ceiling above 85% of full scale), so a voice is as loud as in Elite Intel.

Supertonic reads a full stop out as "dot", as Elite Intel found. FrameShift's scripts are whole sentences without decimals, so a sentence's full stop becomes a comma before synthesis.

The sherpa-onnx runner still includes eSpeak NG (GPL-3) phonemisation, which Supertonic does not use. Licences are listed in [pack attribution](../data/voices/ATTRIBUTION.txt); the model weights are under the [OpenRAIL-M licence](../data/licenses/Supertonic-3-OpenRAIL-M.txt).

Storage, cache, threads, timeout and removal work as described for Kokoro below.

# History: Kokoro voice library — v0.11.0

The rest of this document is the v0.11.0 record of the Kokoro library that Supertonic replaced. Its measurements and receipts are historical.

Available in stable v0.11.0 and the combined Preview. The user approved promotion of the existing Phase 12 speech system and optional local voice library. Stable retains its production identity/data; Preview retains `com.frameshift.command.preview`. No Preview data is copied into production. The original Preview 2 performance and acceptance measurements below remain historical records; no journals are edited and no installer is executed automatically.

## Install and select a voice

1. Install stable v0.11.0 from the official release or use Settings → Check for updates. For isolated testing, close Preview and install the current combined Preview 6 instead. Each channel retains its own data. The model is **not** bundled in either installer.
2. Open **Settings → Voice Announcements → Voice Library**. Select **Download & install Kokoro**. This explicitly downloads 155,628,110 bytes (148.4 MiB) from the pinned upstream releases. Installed assets occupy 191,590,689 bytes (182.7 MiB), plus the bounded audio cache. Allow about 500 MiB free during installation.
3. Alternatively, import both original archives: `sherpa-onnx-v1.12.38-win-x64-shared-MT-Release.tar.bz2` and `kokoro-int8-multi-lang-v1_0.tar.bz2`. Filenames, sizes, archive SHA-256 and every extracted asset must match the bundled manifest. No arbitrary model/executable import is supported.
4. Browse/filter voices, edit the sample text and select **Play Sample**. **Stop Playback** cancels both generation and playback. Samples never change category assignments.
5. Apply the optional recommendations, or use **Assign to** / **Voice Assignments** for individual categories. The recommendation offer can be dismissed permanently. Existing Windows choices are retained as each profile's fallback; defaults remain Windows until you explicitly choose otherwise.
6. In **General**, select the existing audio output, test at a comfortable volume and enable automatic speech when wanted. The four categories and per-event filters retain their existing values. Automatic speech still requires a live watched journal and the active selected Commander.

Recommended starting choices are George (British male) for HGE, Emma (British female) for Exobiology, Michael (American male) for Mining and Daniel (British male) for Other. These are suggestions, not documented acting styles. Any compatible installed voice can be used for any category. This build exposes the 28 documented American/British English voices; it does not claim support for every language embedded in the multilingual model. Official metadata: [Kokoro voices](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md).

## Storage, performance and fallback

Default storage is `voice-library` alongside the existing Preview SQLite database. **Advanced → Choose model storage folder** creates a dedicated `FrameShift-VoiceLibrary-v1` subfolder under your selected local directory. It changes the active library location; it does not move or delete the previous folder. Reinstall/import in the new location. Only folders carrying the manager's ownership marker are modified. Junctions, symbolic links and network storage are rejected.

The default is **CPU, two threads, one generation process, below-normal priority**, a **10-second generation timeout** and **128 MiB audio cache**. Advanced controls allow 1–4 threads, 3–15 seconds and 0–512 MiB cache. There is no persistent loaded model: the hidden generator exits after every phrase and Stop kills it. No inference runs in the background when speech is idle. Cached audio is reused without loading the model. Oldest generated cache files are evicted; personal files are not deleted by cache cleanup. Cache keys include provider, pinned model/runtime, voice, exact text, rate, threads and audio format.

Initial native runs measured approximately **3.6–6.0 seconds** to generate the four uncached profile test phrases, with **278–325 MiB** peak working set in the generator. Cached repeats reported zero generation time; audio-device buffering still applies. Longer text and slower CPUs can take more time or use more memory. The final run's per-phrase measurements are retained in the acceptance receipt. These measurements do not establish Elite Dangerous FPS impact.

Neural speed follows the existing master/profile rates. Volume and the chosen output are applied by the existing SAPI audio backend after generation. GoXLR profiles, Windows defaults, game, chat, microphone and music routing are not changed. A missing selected device refuses playback rather than silently changing devices.

If neural synthesis fails or times out, enabled fallback uses the profile's retained Windows choice or the documented Windows automatic selection. Diagnostics identify fallback and its actual voice/presentation. Disabling fallback makes unavailable Kokoro playback fail explicitly. Refresh/Verify detects missing or corrupt pack assets. Assign Windows voices before using **Remove unused pack**; extra user files block removal.

The existing scheduler still owns priorities, deduplication, six-job capacity, 20-second freshness, 1.5-second category spacing and the 25-second overall playback safety limit. Generation counts toward that limit. System/Commander changes, replay, disconnect, Stop and priority interruption cancel incompatible work. No speech queue is saved or replayed at restart. Very long sample text can be cut off by the existing safety limit; samples are limited to 350 characters.

## Runtime and integrity

The runner is the official **Sherpa-ONNX v1.12.38 Windows x64 shared-MT TTS executable**, with Kokoro 1.0 INT8. It executes in a separate process, requires no system Python and uses an explicit CPU provider. The model's relative eSpeak data paths and British pronunciation code `en` were verified on Windows. A newer tested runner (2.0.1) had removed eSpeak support and skipped out-of-vocabulary words; it was not selected for this integration. [Pinned runtime/source](https://github.com/k2-fsa/sherpa-onnx/tree/v1.12.38), [official model packages](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models).

The manager downloads only two fixed HTTPS URLs, restricts redirects to GitHub release hosts, enforces transfer size and SHA-256, and checks cancellation during network reads, imports and extraction. Imported archives are copied into private staging before verification/extraction. Only 364 curated files are extracted: the TTS executable, required ONNX DLLs, model/voice/lexicon files, pronunciation data and model licence. Archive traversal, links, special files and duplicate selected files are rejected. A complete verified staged installation is renamed atomically into place. Normal cancellation/failure removes staging. Runtime executable/DLL hashes are rechecked before launches; full pack verification runs on catalogue refresh/startup in the speech worker, not the rendering or journal thread.

Licences differ by component: Kokoro and Sherpa sources use Apache 2.0, ONNX Runtime uses MIT, and the older runner includes GPL phonemization components. FrameShift does **not redistribute these archives or link the runtime into its executable**; users explicitly fetch the pinned upstream assets. Attribution and source links are installed with each pack. Do not treat the entire downloaded runtime as Apache-only or redistribute it without meeting its corresponding source/notice obligations. See [pack attribution](../data/voices/ATTRIBUTION.txt) and [eSpeak NG licence](https://github.com/espeak-ng/espeak-ng/blob/master/COPYING).

## Optional engines and limits

Piper, a local speech-server adapter and Qwen3-TTS Voice Designer are **not implemented** in this build. Qwen's official CustomVoice/VoiceDesign execution uses a separate PyTorch/model stack; a compatible isolated runtime and its resource behaviour were not validated here. The acceptance PC has an RTX 4070 Ti SUPER (16 GiB), but that alone does not certify Qwen compatibility. No multi-gigabyte Qwen model, GPU speech runtime, Python installation, LM Studio instance or local server was installed or started. [Official Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS), [Speaches](https://github.com/speaches-ai/speaches), [Kokoro ONNX reference](https://github.com/thewh1teagle/kokoro-onnx).

GPU acceleration, original voice design and non-English voices have no working controls or performance claims. No cloud TTS endpoint, subscription, actor voice, impersonation, speaker cloning or microphone input is included.

## Validation and rollback

Final source commit: `130c23b014a411e7bf939879ac60d110de7e5c9f` on `preview`. TypeScript and the combined Windows installer build passed. Validation passed **676 frontend tests**, **126 Rust tests** (two existing opt-in tests skipped), **31 unique focused browser checks** and **35 packaged native acceptance checks**. Browser and native layout coverage includes 1920×1080, 1600×900, 1366×768, 1080×1920, 1080×960, 900×900, 760×1000 and the supported minimum; the receipt records actual native outer/client dimensions.

Native checks cover both Windows speech and four real Kokoro profiles, selected GoXLR output, editable samples, no automatic assignment migration, interrupted download cleanup, corrupt import refusal, actual trusted downloads, safe removal/storage switching, offline archive reimport, caching, live FSS/HGE/pristine-mining/sample delivery, minimisation, priority interruption, system/Commander/disconnect cancellation, replay isolation, quiet reconnect/restart, four persisted assignments and engine preferences, corrupt-model Windows fallback and the configured generation timeout. In the final run, uncached profile generation took 3,447–5,810 ms; Stop cancelled an in-progress generator within 134 ms. No generator process remained after the test closed.

Installer size: **50,660,261 bytes**. SHA-256: `5188dc9168495bf9355b0ec80463d417d08bb13755c187705622f8fd76a3f59b`. The installer was built but not executed automatically. Initial sandboxed test attempts hit temporary-file permission restrictions; the complete suites passed when rerun with access to their isolated test directories. Existing Vite JSON-import/chunk-size advisories remain non-blocking build warnings.

See [build/native acceptance receipt](local-ai-voices-verification.json) and [native screenshots](screenshots/voice-library/native-1080x960.png). Tests use isolated synthetic journals, SQLite and WebView directories. Native acceptance exercises actual synthesis and SAPI rendering, rather than treating a queued request as successful audio.

Native rendering completion is not a listening test. Physical speakers/headphones, GoXLR faders/mutes, real-device unplug/replug, Elite Dangerous foreground/fullscreen and game FPS/resource contention still need user acceptance. The host network adapter stays enabled; offline capability is exercised through imported packs and local synthesis without speech network calls, not a forced machine-wide network disconnection. Measurements describe this PC and tested phrases, not every machine or species pronunciation.

For silence, use Stop and disable automatic announcements. Before downgrading,
select Windows voices, export a private SQLite backup and close the app. Stable
can return to v0.10.10; retain its data and WebView preferences. Preview remains
separate and can be closed/uninstalled independently. Never copy its database
over production data, and never edit journals for a rollback.
