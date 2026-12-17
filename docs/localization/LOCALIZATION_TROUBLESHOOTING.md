# Localization troubleshooting

| Symptom | What to check |
| --- | --- |
| Interface stays English | Open Language & Voice and check the effective language. The five supplemental interface languages are still Preview-only. In the Preview, choose a supported language manually if you want to override automatic selection. |
| Follow Elite Dangerous picks an unexpected language | Check the connected journal directory and the latest accepted live journal header. Missing, invalid and unsupported headers preserve the previous accepted language where available, with the system language and English as fallbacks. |
| Terminology remains English | FrameShift preserves canonical names where a matching translation or trusted journal name is absent. Locally assigned names and scientific species names can legitimately remain unchanged. |
| Overlay is missing or text clips | Check the component's overlay settings, target window, scale and position. Try the supported windowed or borderless mode. On Linux, check the compositor and the X11/XWayland limits in the platform matrix. Record the overlay, language and scale for a rendering report. |
| Discovery popup is missing | Check the category and destination in Notifications, and review the in-app history. A game-only popup needs an eligible game window. The existing native FrameShift popup is separate from the operating system notification centre. |
| Speech pack or voice is unavailable | Open Voice Library and install or verify the pinned Supertonic pack. You can import the original runtime and model archives offline. For an older Windows pack, use Update Supertonic runtime. Choose a Supertonic voice profile after verification. |
| Speech uses a different language from the app | Check the speech setting for Match application language or the independent locale. Confirm the effective speech language and use a voice preview. |
| No audio | Check Voice Announcements volume and selected output. On Windows, select an available device or the default. On Linux, check the system's default output and the existing PipeWire, PulseAudio or ALSA player. |
| Cold speech is slow | The local model initializes on a cache miss. Check local disk space, runtime integrity and the voice library diagnostics. Repeating the same phrase can use the existing bounded cache. |
| Offline installation fails | The Windows installer may need WebView2 on a clean host. Provision required system dependencies and the original voice archives before disconnecting. Preview and production use different data directories. |
| Startup, install or upgrade fails | Keep the existing database and logs. Verify package identity, architecture and prerequisites and inspect startup diagnostics. Back up the current profile before attempting repair or restoring data. |

[Platform matrix](LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) · [Language settings](LOCALIZATION_LANGUAGE_SETTINGS.md) · [Voice runtime](LOCALIZATION_SUPERTONIC_RUNTIME.md)
