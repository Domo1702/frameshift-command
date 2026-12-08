# Changelog

## 2.0.0-rc.1 Preview · Unreleased

- Added an English master catalogue and Preview packs for German, French, Spanish, Russian and Brazilian Portuguese. Language selection, locale-aware formatting and translated accessibility labels update at runtime.
- Added canonical Elite Dangerous terminology lookup and search across languages. Historical records and Commander data continue to use their existing identifiers.
- Localized overlay captions, Tactical HUD text, FrameShift notifications and notification history. Open windows receive language changes through the shared localization session.
- Use Supertonic 3 for FrameShift speech in all six locales with a separate speech language choice. The pinned Windows worker accepts UTF-8 and validates generated and cached audio. Existing Elite Intel page and gameplay tools continue to use the established integration.
- Added offline validation, source-change reports, translator packets, dry-run imports and package resource receipts. Preview keeps independent storage and the already established x64 NSIS, DEB, RPM and AppImage targets.
- Windows runtime and speech playback have reference-host evidence. Native linguistic review, physical overlay and audio-device testing, full installer lifecycle, and native Linux acceptance remain open. [Localization evidence](docs/localization/LOCALIZATION_DOCUMENTATION_INDEX.md)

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
