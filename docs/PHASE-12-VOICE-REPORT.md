# Phase 12 implementation and acceptance

Implemented on private Preview only. Shared build **0.11.0-preview.1**, identity `com.frameshift.command.preview`. Master remains `e70c072af8429bac05ea7192b8f36b99c7d5344f` (stable v0.10.10); no public release, production manifest, signing-key or installer execution changes.

## Delivered

- Offline Windows SAPI synthesis and installed standard Microsoft desktop-voice discovery, with truthful gender/fallback reporting. No actor/character voice, cloud API, microphone or runtime installer.
- Four independent profiles, per-category and per-type switches, master/profile rates and volumes, explicit SAPI output devices, previews and Stop in Settings → Voice Announcements. Defaults are off and saved through existing isolated preferences.
- Accepted unified-event handoff, deterministic verified/uncertain scripts, native queue, priority/preemption, fair turn, deduplication, bounded age/capacity/cooldown, old-sample replacement and lifecycle cancellation. Beep/speech double audio is prevented.
- Existing visuals, history, replay isolation, journal monitoring, source consent, Explorer and Powerplay preserved. No second detector.

## Build

Installer: `F:\AI Tools\Elite Dangerous tool\ED Companion\.tools\preview\delivery\FrameShift Command Preview_0.11.0-preview.1_x64-setup.exe`

Portable test executable: `F:\AI Tools\Elite Dangerous tool\ED Companion\.tools\preview\FrameShift-Command-Preview.exe`

Installer bytes: **50,516,164**. SHA-256: `104134DC421F8E1D12BF49ECD4ECFAC18231F15B027DDA488918690814EE93CD`. Build via `npm run desktop:preview`; installer was not executed automatically. It upgrades the existing shared Preview identity and leaves Production data separate.

## Tests and native results

TypeScript and final combined Windows build passed. **673 frontend tests**, **116 native-feature Rust tests** (two existing ignored), and **31 browser checks** passed. Final expanded native acceptance passed all checks below using synthetic journals, isolated SQLite/WebView data and actual low-volume SAPI rendering.

- Four profile previews completed through real SAPI. Explicit Zira selection and explicit GoXLR output routing were honoured.
- A missing requested voice used a labelled fallback; a missing selected output refused playback with an error.
- Fresh FSS, confirmed HGE, grouped pristine-mining and genetic sample events travelled through the unified manager to native speech. Sample speech completed while the real app window was minimised.
- Stop and urgent priority interruption cancelled playback. System changes, Commander selection and disconnection cancelled incompatible speech.
- Repeat suppression, replay isolation and quiet historical/reconnect baselines held. A fresh process restored preferences with no spoken backlog.

An earlier expanded native attempt timed out because its fixture repeated unchanged sample progress, which correctly remained silent under repeat suppression. The test was corrected to a genuinely different synthetic sample; no product behavior was changed for that test. Final test failures: **zero**.

## Limitations and unverified scenarios

The acceptance PC exposes **Microsoft Hazel Desktop - English (Great Britain)** and **Microsoft Zira Desktop - English (United States)**, both female. Male-preferred HGE/Mining/Other profiles visibly fall back; no male voice was installed or falsely labelled. Only standard SAPI-compatible Microsoft desktop voices are supported in this phase; OneCore/Narrator-only and third-party engines are excluded. Refresh after installing/removing compatible voices.

Windows accepted and completed native rendering, including explicit GoXLR selection, but physical speaker/headphone audibility, faders/mutes, actual Elite Dangerous foreground/exclusive fullscreen and physical sleep/resume remain unverified. The network adapter was not disabled; offline operation uses the local provider and has no speech network calls. A missing selected output refuses playback with an error rather than silently rerouting. The 25-second safety limit can stop an unusually slow/long utterance.

## Use and rollback

Install the shared Preview, open Settings → Voice Announcements and enable speech only when wanted. Select voices/output, test each profile and confirm physical audio. Automatic announcements require a live watched journal and the selected active Commander; visual popup duration does not limit speech. Disable the master voice toggle or use Stop to silence it. To return to Stable, close Preview and launch the unchanged stable app; keep its data separate. Retain a private Preview database backup before downgrading the Preview application.

[Usage and architecture](voice-announcements.md) · [Versioned build/test receipt](voice-announcements-verification.json) · [Sanitised native receipt](voice-announcements-native-verification.json) · [Source/privacy audit](voice-announcements-source-audit.json) · [Native Settings screenshot](screenshots/voice-announcements/native.png).
