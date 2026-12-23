# Changelog

## 2.1.0 (unreleased) — HUD Settings

- Added dedicated Tactical HUD Configuration Mode with uninterrupted desktop visibility, even when Elite Dangerous is unfocused or closed.
- The cockpit layout editor updates a labelled native demonstration preview as panel position, scale, opacity, colour and visibility change. Save & Exit commits the settings, while Cancel Changes restores the saved configuration.
- Added optional persistent HUD pinning, a configuration shortcut, and position and settings resets. Panel positions remain within the supported visible desktop area and missing preview monitors fall back to the primary display.
- Gameplay retains its focus, session, menu and emergency visibility rules, with optional focus-loss pinning. [HUD configuration guide](docs/tactical-hud/HUD-SETTINGS.md)
- With Elite Intel connected, "show the mirror", "hide the mirror" and "is the mirror on" control the VR cockpit mirror by voice on Windows while the mirror is enabled. [Cockpit mirror by voice](docs/ELITE-INTEL.md#vr-cockpit-mirror)
- With Elite Intel connected and the Tactical HUD showing in a headset, "capture my seat position" captures the seated reference from inside the headset, with the mirror on or off. [Seat position by voice](docs/ELITE-INTEL.md#seat-position)
- With Elite Intel connected, "scroll down", "scroll up" and "scroll to the top" move the open FrameShift page. [Scrolling by voice](docs/ELITE-INTEL.md#scrolling)

## 2.0.1 — Flight Recorder and Tactical HUD fixes

- Added an opt-in local Flight Recorder with bounded technical history, redacted diagnostics and encrypted support bundle export.
- Updated FrameShift Command app icon and header branding.
- Fixed a language-dependent demonstration marker that could prevent the Tactical HUD from starting in non-English locales.
- Improved settings delivery, bounded retry and artwork recovery while retaining the existing native HUD protocol and gameplay safety gates.
- Added refreshable redacted diagnostics for preference persistence, presentation validation and synchronization, renderer startup and application language.

## 2.0.0

- Added an English master catalogue and translations into German, French, Spanish, Russian and Brazilian Portuguese. Language selection, locale-aware formatting and translated accessibility labels update at runtime.
- The five translations are available in every build without native-speaker review. **Settings → Language & Voice** says the review is pending and asks commanders to report wording problems, which are fixed as they are reported.
- Translated the Powerplay Intelligence and Network panels, units and plural counts, adaptive Tactical HUD reasons, mining advice and error messages, including errors from the back end.
- English dates, times and numbers use FrameShift's own English formats instead of following the operating system's locale.
- Added canonical Elite Dangerous terminology lookup and search across languages. Historical records and Commander data continue to use their existing identifiers.
- Localized overlay captions, Tactical HUD text, FrameShift notifications and notification history. Open windows receive language changes through the shared localization session.
- Use Supertonic 3 for FrameShift speech in all six locales with a separate speech language choice. The pinned Windows worker accepts UTF-8 and validates generated and cached audio.
- While Elite Intel is connected and ready, it speaks FrameShift's announcements in the speech language, so the two apps never talk over each other; Supertonic speaks otherwise. **Speak through Elite Intel** is on by default. [Integration guide](docs/ELITE-INTEL.md#speech)
- Elite Intel can say what a saved build still needs engineered and who can do it, find an engineer, and list Powerplay targets. After a market alert names a station in another system, saying "take me there" has Elite Intel plot the route to that system.
- The docked station page names station services FrameShift has no tile for instead of hiding them. Hera Tani's rank requirement reads as an Imperial Navy rank. Stored Modules and Ships & Builds show blueprint names instead of internal ids.
- Added offline validation, source-change reports, translator packets, dry-run imports and package resource receipts. Preview keeps independent storage and the already established x64 NSIS, DEB, RPM and AppImage targets.
- Windows runtime and speech playback have reference-host evidence. Physical overlay and audio-device testing, full installer lifecycle, and native Linux acceptance remain open. [Localization evidence](docs/localization/LOCALIZATION_DOCUMENTATION_INDEX.md)

## 1.0.1

- Spansh system, market and route requests share pacing and rate-limit recovery. [Release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v1.0.1)

## 0.12.4

- Closing the main window exits FrameShift, including the Navigation and Fleet Carrier overlays, journal watcher, and Elite Intel connection.
- Elite Intel can open named tabs in Materials, Commodities, Engineering, Ships & Builds, Explorer and Fleet Carrier. Use a compatible Elite Intel build that accepts the Windows WebView origin. [Integration guide](docs/ELITE-INTEL.md).

## 0.12.3

- Settings uses seven categories and opens one section at a time. Notification delivery, discovery alerts and game overlay controls have separate sections.
- **Settings → Integrations → Elite Intel** offers an optional local connection for opening FrameShift pages. It starts off and requires the companion's page-control extension.
- **Settings → Data & Updates** groups application updates, backups, diagnostics and build information.

## 0.12.2

- Compact 88-pixel material cards across Raw, Manufactured, Encoded, Guardian and Thargoid rows. Grade above the icon, material name and owned/maximum count stay visible; card progress bars are removed. Existing tabs, filters, family headings, favorites and details are retained.
- Correct material bundle overflow: when 199 of 200 slots are occupied, a three-unit pickup accepts one. Later crafting, trades and rewards use the corrected inventory.
- One-time retained-journal inventory repair corrects saved over-counts and subsequent consumption. Full journal snapshots remain authoritative; unverified special-material limits remain unknown. Other Commander state, layouts, consent and journal offsets are preserved.

See the [Preview guide](docs/PREVIEW.md#historical-preview-downloads) for private historical builds.
