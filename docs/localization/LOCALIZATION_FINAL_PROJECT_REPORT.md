# FrameShift 2.0.0 localization project

| Phase | Delivery | Evidence and remaining work |
| --- | --- | --- |
| L0 | Audited user-facing surfaces, game entities and data boundaries. Established the central architecture and phased rollout. | [Audit report](LOCALIZATION_PHASE_L0_REPORT.md) records the historical inventories and assumptions. |
| L1 | Added canonical locale settings, Rust resolution, typed resources and per-window synchronization. | [Infrastructure report](LOCALIZATION_PHASE_L1_REPORT.md) records fallback and independent mode tests. Native OS/journal diversity remains open. |
| L2 | Extracted English desktop messages into sixteen namespaces, with stable IDs and argument preservation. | [Extraction report](LOCALIZATION_PHASE_L2_REPORT.md) tracks classifier limits and remaining dynamic copy. |
| L3 | Introduced canonical, localized and aliased terminology resources with versioned provenance. | [Terminology report](LOCALIZATION_PHASE_L3_REPORT.md) records the tested categories and unresolved source terms. |
| L4 | Shipped five additional Preview packs, locale-specific plurals, browser switching and pseudo-localization. | [Language pack report](LOCALIZATION_PHASE_L4_REPORT.md) records resource and browser checks. Native linguistic review remains pending. |
| L5 | Connected localization to overlays, structured notification copy and notification history. | [Overlay and notification report](LOCALIZATION_PHASE_L5_REPORT.md) distinguishes translated and retained source fields. Real game focus and display coverage remain open. |
| L6 | Made Supertonic the sole speech provider. Added independent language, six speech catalogues, existing priority behavior and Unicode synthesis. | [Speech integration report](LOCALIZATION_PHASE_L6_REPORT.md) covers the 66-utterance Windows sweep, pack integrity and recovery. Listening and native Linux are open. |
| L7 | Validated Windows Preview, 36 locale pairs, real playback, synthetic journals and executable-to-executable profile upgrade. | [Cross-platform report](LOCALIZATION_PHASE_L7_REPORT.md) records SQLite integrity and queue evidence. Installer registration, Linux runtime, physical hardware and full offline acceptance remain open. |
| L8 | Added maintenance gates, translation packet exchange, repeatable inference and package resource receipts. Delivered the private development update and generated all four supported Preview formats. | [Delivery report](LOCALIZATION_PHASE_L8_REPORT.md) records Windows and Ubuntu verification, CI success and the remaining native and linguistic gates. |

## Language readiness

| Locale | Desktop | Overlays | Notifications | Speech | Linguistic review |
| --- | --- | --- | --- | --- | --- |
| en-GB | Master and Windows | Windows reference | Shared templates and browser coverage | Windows inference and playback | Source master. Accent/listening review pending |
| de-DE | Released 2026-12-08, Windows | Windows reference | Pack and browser coverage | Windows inference and playback | Pending |
| fr-FR | Released 2026-12-08, Windows | Windows reference | Pack and browser coverage | Windows inference and playback | Pending |
| es-ES | Released 2026-12-08, Windows | Windows reference | Pack and browser coverage | Windows inference and playback | Pending |
| ru-RU | Released 2026-12-08, Windows | Windows reference | Pack and browser coverage | Windows inference and playback | Pending |
| pt-BR | Released 2026-12-08, Windows | Windows reference | Pack and browser coverage | Windows inference and playback | Pending |

The Windows runs exercised the native windows and localized surface rendering on the reference host. Track full physical in-game behavior, notification variants and native Linux separately. [Translation coverage](LOCALIZATION_TRANSLATION_COVERAGE.md) · [Platform matrix](LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) · [Installer artifact matrix](LOCALIZATION_ARTIFACT_MANIFEST.md)

The ongoing release gates include Linux native operation, full installation and rollback, offline desktop acceptance, physical audio and overlay behavior, and native-speaker review. [Release verdict](LOCALIZATION_RELEASE_READINESS.md)
