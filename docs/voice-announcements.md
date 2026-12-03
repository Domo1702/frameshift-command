# Phase 12 — offline voice announcements

**Current extension:** [Preview 0.11.0-preview.2 Local AI Voice Library](local-ai-voices.md) adds explicitly installed local neural voices (Supertonic 3 since 2.0.0, Kokoro before), samples, per-category neural assignments and managed CPU generation through this same scheduler. This document and its original receipts describe the Windows-only Preview 1 foundation; use the extension guide for the current installer and Settings sections.

Implemented in the shared **Preview 0.11.0-preview.1**. Stable remains **v0.10.10**. This phase does not publish a release, update the production feed, change the signing key, create another application identity or promote Master.

## Configure and use

1. Run the shared Preview installer at `.tools/preview/delivery/FrameShift Command Preview_0.11.0-preview.1_x64-setup.exe`. It uses the existing `com.frameshift.command.preview` identity and Preview data directory. No installer is run automatically.
2. Open **Settings → Voice Announcements**. Automatic speech is **off by default**. Connect and watch the live journal folder, then enable it when wanted.
3. Choose the announcement level and category switches. Important mode includes important discoveries, genetic sampling/analysis and significant confirmed mining. Predicted HGE and community mining notices also require their individual switches and **All enabled categories**. Other/Powerplay is off by default. Routine route updates and merit notices remain silent.
4. Choose a Windows speech output. **Windows default output** follows normal Windows routing; explicit choices route only FrameShift speech through the selected SAPI output. No system defaults, GoXLR routing, microphone, Discord or game settings are changed.
5. Set master volume/rate and each profile's installed voice, volume and rate. Master/profile volumes multiply; rates add within the Windows supported range. Changing controls saves preferences and cancels incompatible active/queued speech.
6. Use the profile preview buttons or **Test announcement**. Tests identify themselves audibly and can run while automatic speech is off. **Stop speaking** cancels the current utterance and pending queue; later eligible discoveries can still speak.

Notification category switches, sample-collection switches and per-Commander Explorer discovery filters remain authoritative. Speech is independent of popup location and the visual 3/5/10-second timer: switching visual popups off does not itself disable voice. Disable voice in this panel to silence automatic speech. Simulated replay and imported history never enter normal live speech.

## Profiles and available Windows voices

| Profile | Preferred gender | Default cadence |
| --- | --- | --- |
| HGE | Male | Slightly slower, calm |
| Exobiology | Female | Normal, clear |
| Mining | Male | Slightly slower, informative |
| Other | Male | Normal, neutral |

These are selection preferences, not gender labels imposed on a voice. Settings shows the effective installed voice and its reported gender. An explicitly selected voice is respected regardless of gender. If it disappears, selection falls back to an available voice matching the preferred gender, then to another available voice with a visible warning. Rate changes do not change a voice's gender or create an actor/character impression.

Only legitimately registered **standard Microsoft SAPI-compatible Windows desktop voices** are enumerated in this phase. Third-party SAPI engines with unknown licence or network requirements are excluded. Narrator/natural/OneCore-only voices may not expose a SAPI token and therefore may not appear. No registry copying, voice registration hacks, voice downloads, actor recordings, cloning or cloud providers are used. A compatible Windows voice must already be available to this application.

On the acceptance PC, SAPI exposed **Microsoft Hazel Desktop (UK)** and **Microsoft Zira Desktop (US)**, both female. Exobiology can use either directly. HGE/Mining/Other correctly report a female fallback because no male SAPI-compatible voice was available. Nothing was installed to manufacture the requested male voices.

If a selected output disappears, speech fails with a visible error rather than silently moving to another device. Select an available output or Windows default and test again. **Refresh voices & outputs** re-enumerates the Windows catalog. A missing engine/voice or synthesis/playback error does not interrupt the journal watcher or visual discoveries.

## What is spoken

Scripts are deterministic, concise and maintained separately from the engine. Names are sanitised and length-bounded; markup, URLs, raw JSON and game symbol identifiers are not passed to synthesis.

- **HGE:** confirmed signals use journal evidence; predicted opportunities say “possible” and are opt-in. Optional expiry warnings use the accepted notification's actual journal signal expiry, never its visual popup TTL. An expired event is rejected and obsolete warnings are discarded.
- **Exobiology:** biological signals, supported possibilities, actual sample names/progress and completed analysis. Scan predictions say “possible”; genus/environment matches do not become surface identifications. At most one species name is spoken from a list. Missing progress is not invented. High-value candidates preserve uncertainty; scripts do not invent payouts or first-discovery bonuses.
- **Mining:** confirmed hotspot/reserve evidence stays distinct from opt-in community reports. A parent-body group produces one announcement per relevant evidence level, rather than speech for every mineral or ring update.
- **Other:** only individually enabled important confirmed Powerplay events currently qualify. There is no blanket miscellaneous announcement switch that revives retired route/merit messages.

## Architecture and lifecycle

`NotificationManager.accepted` is the only discovery handoff. Existing producers, eligibility checks, archive identity and grouped updates remain in place. The bridge sends accepted records to `voice_enqueue` before visual delivery; it creates no independent discovery detector. The native scheduler rechecks active Commander, selected display profile, current system, watcher state, replay state, event age and signal expiry.

`voice_core.rs` owns scripts, profile resolution, sanitisation and bounded scheduling. `voice.rs` manages preference storage, native context guards, commands and the worker. `speech_windows.rs` implements the provider interface using Windows SAPI `ISpVoice`. With "Speak through Elite Intel" on and Elite Intel offering the speech lifecycle, the worker hands each line to Elite Intel instead (`speech_elite_intel.rs`, `docs/ELITE-INTEL.md` "Speech"); the scheduling, priority and staleness rules here are unchanged, and a voice sample always plays locally. Tactical HUD alerts skip this page's switches only while Elite Intel speaks them; spoken locally, they need announcements, the Other category and, with important-only, an urgent priority. COM objects are created, used, purged and released on one owned thread. Speech is asynchronous; the worker polls completion without blocking journal processing. The provider trait leaves a future licensed provider possible without changing notification eligibility; no such provider is implemented.

Priority is important confirmed discoveries/urgent warnings, then genetic collection/analysis, significant mining, then routine information. Queue capacity is six, ordinary queued events expire after 20 seconds, category spacing is 1.5 seconds, and active speech has a 25-second safety limit. After three urgent deliveries, an eligible older item gets a protected turn. New urgent discoveries can interrupt lower-priority speech that is not on its protected turn. A Tactical HUD `Critical` alert interrupts any lower-priority speech, a protected turn included. New sample progress replaces obsolete queued sample steps for that organism. Limits are internal constants.

Identity deduplication always applies; optional repeat suppression additionally works within the current native visit. No speech queue or spoken backlog is persisted. Commander/system changes, disconnect and replay cancel incompatible speech and discard queued items. Clock reversal or a worker gap over five seconds clears the queue and cancels active speech after resume. Actual long-sleep hardware acceptance remains manual.

The main WebView already has background throttling disabled. Native acceptance verifies fresh journal-to-speech delivery while the real window is minimised. Once accepted, queue/playback and cancellation run natively, independently of visual visibility or expiry. Historical/reconnect baselines remain quiet. Existing `MessageBeep` support is preserved for ineligible events and overlay tests; a speech-owned event does not also beep.

Preferences use the existing SQLite infrastructure under `voice_announcements_v1`. Preview/Production identities remain isolated. Synthetic native tests use an additional explicit test-directory override and never touch real game journals. The feature contains no speech network calls and accesses no microphone or game memory.

## Validation and limits

The versioned acceptance receipt records final counts, installer hashes and native checks. Frontend tests cover accepted-event delivery without visuals, deduplication, replay/category/history rejection and beep/speech exclusivity. Rust tests cover defaults/persistence, all profile assignments, missing voices/outputs, synthesis errors, uncertainty, expiry semantics, queue bursts, fair ordering, cancellation/context, sample replacement, sanitisation, Unicode bounds and suspension-clock detection. Browser tests exercise controls, saved choices, explicit previews/stop, truthful fallbacks, missing devices, compact layouts and existing notification regressions.

`scripts/voice-announcements-smoke.mjs` launches the packaged Preview with isolated synthetic journals and SQLite/WebView data. It invokes the real SAPI provider at low application volume and checks rendering completion/errors, explicit voice and GoXLR output selection, real minimisation, fresh FSS/HGE/pristine-mining/sample events, cancellation, deduplication, replay, reconnect and a fresh process restart. It deliberately never runs the installer.

Native completion means Windows SAPI accepted and completed rendering without a reported playback error. **It does not certify what a person heard through physical speakers/headphones, GoXLR faders/mutes, exclusive fullscreen Elite Dangerous, or physical sleep/resume.** No physical audio recording or live-game acceptance is claimed. Offline capability is exercised through the local provider and zero speech network calls; the host network adapter was not disabled because that would affect other applications.

The implementation uses Microsoft's [ISpVoice API](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ms720570(v=vs.85)) and [voice selection](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ms719807(v=vs.85)). Windows voice availability and SAPI output routing determine the actual installed choices.
