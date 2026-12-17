# Windows and Linux localization plan

Phase L5 continues using the same Canvas text-artwork path for the native HUD
on Windows and Linux. Both bundled fonts contain the sampled Latin and Cyrillic
characters. The Linux native fallback text path and WebKitGTK, physical monitor
and VR acceptance remain pending.
[Platform and test results](LOCALIZATION_PHASE_L5_REPORT.md)

Windows and Linux share Rust event logic, locale state and bundled translations. The standard installer for each platform should contain all six locale packs and the English fallback. The Preview identifier and data remain isolated. `src-tauri/tauri.conf.json`, `tauri.preview.conf.json`, `tauri.linux.conf.json`, `scripts/build-preview.ps1`, `scripts/build-preview-linux.mjs`, `packaging/preview-builder/`, `.github/workflows/linux-build.yml`, `docs/PREVIEW.md` and `docs/PREVIEW-BUILDER.md` describe packaging and channels at the audited `af8c9e1` baseline. Linux overlay and Supertonic acceptance require their own platform runs.

| Area | Windows | Linux |
| --- | --- | --- |
| Application language | Prefer the user's ordered Windows UI language names, using `GetUserPreferredUILanguages` or an existing equivalent binding. Use system regional settings independently where displayed. Verify preference updates after user/session changes and stale startup revision handling. | Read desktop/process UI-language preferences. Evaluate colon-delimited GNU `LANGUAGE` with its non-C locale constraint, then derive the message locale using `LC_ALL`, `LC_MESSAGES`, `LANG` precedence. Ignore sentinel and malformed values, normalize encodings/modifiers and verify desktop launcher behavior. |
| Formatting | WebView2 `Intl` with explicit locales and zone semantics. Native parity tests include UTC deadlines, numeric separators and ratio vs percent inputs. | WebKitGTK `Intl` and native parity, including lean installs, CLDR differences and localized display independent of exported machine-readable formats. |
| Text rendering | Verify WebView2 and DirectWrite under mixed monitor DPI, Consolas/fallback coverage, minimum dimensions and long labels. | Verify WebKitGTK and GTK system fonts, then implement Unicode HUD rendering for X11/XWayland. Native Wayland behavior is a platform verification item. |
| Packaging | Existing NSIS and Tauri resources. Use built-in NSIS language assets plus reviewed custom language files where applicable. Keep app language independent from installer locale. The current WebView2 config uses `downloadBootstrapper`; fresh fully offline installs need a preinstalled runtime or a separately approved offline bundler option. | Existing deb/rpm/AppImage targets with build-specific artifacts. Include verified shared libraries, Tauri resources and HUD executable rights. Test with the target distro's WebKitGTK, GTK, GLX/XWayland and system notification service availability. Package-manager copy and desktop-entry metadata use platform mechanisms. |
| Runtime and playback | Pinned x64 Sherpa EXE and ONNX DLLs, local CPU. Preserve selected WAV output; confirm Unicode paths, audio device loss and offline import. | Pinned x64 Sherpa executable plus shared ONNX library, executable bits and compatible system ABI. Test PipeWire, PulseAudio, ALSA and absence of players. ALSA volume limitation needs a localized status. |
| Offline and upgrades | App translations ship offline. Test disconnected update/install with WebView2 available, verified speech archives to import, and persisted SQLite, voice and overlay settings. | App translations ship offline with installed system prerequisites. Verify package dependencies in clean offline images, archive import and permissions on XDG paths. Test update and independent Preview installation. |

[Microsoft UI language API](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getuserpreferreduilanguages) · [GNU gettext locale variables](https://www.gnu.org/software/gettext/manual/gettext.html#Locale-Environment-Variables) · [Tauri Windows installer guidance](https://tauri.app/distribute/windows-installer/) · [Tauri NSIS and bundle config](https://tauri.app/reference/config/#nsisconfig)

Embed or import verified UTF-8 translation resources using the Vite bundler and Rust build step. Use Tauri's resource resolver for external packaged assets and application paths for user-managed voice packs. Keep native subprocess arguments and read-only journal paths in platform-native path types for as long as possible. Verify space, accent and Cyrillic paths in user names, home, journal, archive and install directories, including Windows path length handling and Linux executable/noexec mounts. `speech_local.rs` reconstructs the output argument from a display path, so check exact round-trip before claiming every path works. Missing resources fail gracefully using bundled English and a status where useful.

Windows-only NSIS configuration can support regional installer language entries and translated custom messages, subject to packaging-tool support and native review. Linux packaging locales for launchers/descriptions require a focused decision. Keep filenames, installer identifiers, database names, package names, brand and channels stable. Add reviewed font notices where redistributing a fallback. Product owners should approve supported Linux distro/display/audio combinations, package expectations, any separately bundled WebView2 runtime, and rights for offline speech assets before public claims.

Capture actual app, renderer, audio helper and model memory usage, packaged sizes, cold and warm speech timing, rendering and telemetry latency. Use representative lower-spec CPU systems on both platforms plus the current Preview reference hardware. Phase L0 performed static analysis and upstream checks. No platform, installer or timing acceptance is implied. [Supertonic requirements](LOCALIZATION_SUPERTONIC_ARCHITECTURE.md) · [Verification plan](LOCALIZATION_TEST_PLAN.md)

## L6 handoff

The Windows package now uses the verified UTF-8 Sherpa C API for multilingual speech. Linux keeps the current CLI and playback order, with native interpreter/library resolution and device validation still required on the supported distributions. Check the [runtime notes](LOCALIZATION_SUPERTONIC_RUNTIME.md) and the [L6 platform matrix](LOCALIZATION_PHASE_L6_REPORT.md).

## L7 evidence

See the [L7 platform matrix](LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) for actual Windows, X11 and Wayland coverage and the [L7 report](LOCALIZATION_PHASE_L7_REPORT.md) for evidence.
