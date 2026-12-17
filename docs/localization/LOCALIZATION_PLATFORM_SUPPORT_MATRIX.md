# Localization platform support matrix

The project packages Windows x64 through NSIS and Linux x86-64 through DEB, RPM and AppImage. The Preview uses a separate identity and data directory on both platforms. Ubuntu 22.04 is the existing Linux build runner. A package format indicates a build target. Acceptance depends on the distribution, desktop, compositor and audio setup.

The L8 Windows reference run repeated the complete 36-pair application and speech language matrix and six-locale software playback through the extracted NSIS candidate. L8 also built and inspected all three Linux packages on Ubuntu 22.04, tested the native HUD in Xvfb, and started the installed DEB with a disposable profile. Interactive Linux X11, Wayland and audio acceptance remain open. The table preserves the L7 evidence. [L8 report](LOCALIZATION_PHASE_L8_REPORT.md) · [Installer validation](LOCALIZATION_INSTALLER_VALIDATION.md)

| Environment | L7 status | Evidence or blocker |
| --- | --- | --- |
| Windows 11 x64 26H2 build 26300.9974, WebView2, interactive desktop | Native Preview exercised | Tauri WebDriver, isolated Preview data, synthetic journal and real Windows audio |
| Windows 10 and other Windows 11 builds | NOT TESTED | One local Windows host was available |
| Windows administrator and standard-user installer matrix | NOT TESTED | Installer extracted and exercised from a disposable directory. A separate account or VM is needed for install registration, shortcuts and uninstall |
| Linux x86-64, Ubuntu or comparable X11 | BLOCKED | No runnable Linux host or VM was available for the L7 working tree. Earlier Xvfb packaging and HUD evidence uses a different source tree |
| Linux x86-64, native Wayland and XWayland | BLOCKED | Native session, compositor and physical game focus need validation |
| Linux Mint, Fedora or other RPM distributions, Arch, SteamOS | NOT TESTED | Establish the supported combinations before advertising support |
| Other CPU architectures | NOT APPLICABLE | Current shipping configuration targets x64 and the speech manifests pin x64 runtime archives |

| Capability | Windows reference host | Linux X11 | Linux Wayland |
| --- | --- | --- | --- |
| Application startup and locale switching | Native extracted Preview | BLOCKED | BLOCKED |
| Clean installation and uninstall | NOT TESTED | BLOCKED | BLOCKED |
| Automatic locale detection | English OS and synthetic French and Russian journal headers | BLOCKED | BLOCKED |
| Terminology and search | Shared tests and French material planner browser checks | BLOCKED for native UI | BLOCKED for native UI |
| Overlay localization | Existing native WebView overlay windows | BLOCKED | BLOCKED |
| Physical game overlay, focus and screen scaling | NOT TESTED | BLOCKED | BLOCKED |
| Dedicated FrameShift popup and history | Browser fixtures and earlier native evidence | BLOCKED | BLOCKED |
| OS notification centre and system tray | NOT APPLICABLE to the existing localization path | NOT APPLICABLE | NOT APPLICABLE |
| Supertonic initialization, inference and playback | Real pinned pack and existing Windows output | BLOCKED | BLOCKED |
| Settings persistence | Native restart | BLOCKED | BLOCKED |
| Full offline and background operation | Partial evidence. See L7 report | BLOCKED | BLOCKED |
| Recovery | Native archive and WAV checks, plus Rust queue and failure tests | BLOCKED | BLOCKED |

Microsoft identifies build 26300 as Windows 11 26H2. [Windows 11 release channel reference](https://blogs.windows.com/windows-insider/2026/08/27/releasing-windows-11-version-26h2-to-the-release-preview-channel/)

[L7 report](LOCALIZATION_PHASE_L7_REPORT.md) · [Cross-platform design](LOCALIZATION_CROSS_PLATFORM_PLAN.md)
