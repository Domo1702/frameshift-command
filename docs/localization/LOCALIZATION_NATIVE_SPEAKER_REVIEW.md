# Native-speaker review

Review the isolated Windows FrameShift Command Preview with simulated replay
or synthetic journals. Select the target language under Settings → Language
& Voice. Keep speech independently set to English while reviewing the
interface. Switch back to English to see the source meaning of a visible
phrase. Screenshots, notes and the glossary can be used without access to the
private repository.

1. Review the navigation, settings, onboarding, empty states and error
   recovery. Check small-window layout, keyboard focus, accessible names and
   matching labels when opening and closing dialogs.
2. Visit the commander dashboard, mining, exploration, exobiology, combat,
   markets, engineering and route panels. Compare any named game entity
   against the actual game locale or L3 glossary. Verify that proper names,
   symbols, evidence strength and market quantities retain their meaning.
3. Check one, few, many, zero and fractional examples as applicable. Include
   the surrounding text, units and natural word order when reviewing a
   dynamic or gender-dependent phrase.
4. Have a second reader review critical alert and notification meaning.
   Read the translated speech templates aloud using representative example
   values. Model pronunciation and playback are tracked separately in L6.
5. Record locale, Preview build, page, steps, visible text, proposed
   correction, severity, and screenshot or sanitized fixture. Supply the
   semantic key if available. A product maintainer can match the visible
   phrase to its key when the reviewer has no source access.

Strip Commander names, system locations from private logs and account
identifiers from review attachments. Keep the current review record within
the project or share it through a separately authorized channel. Granular
findings belong in the [translation issues inventory](LOCALIZATION_TRANSLATION_ISSUES.md).

| Locale | Native-speaker review | Critical second review | Spoken review |
| --- | --- | --- | --- |
| de-DE | Pending | Pending | Pending |
| fr-FR | Pending | Pending | Pending |
| es-ES | Pending | Pending | Pending |
| ru-RU | Pending | Pending | Pending |
| pt-BR | Pending | Pending | Pending |

## Speech acceptance after L6

Use speech-only review samples with the actual Supertonic style and language code. Review urgent alert clarity, credit readout, HUD phrasing, FSD and other abbreviations, biological names and proper nouns. Record locale, style, a short phrase identifier, the issue and the expected reading. UK and Brazilian accent assessment is still open. See [speech pronunciation](LOCALIZATION_SPEECH_PRONUNCIATION.md).

## L7 evidence

The Windows runs verify rendering and software playback. Native-speaking reviewers still need to assess the five additional UI languages, the Russian onboarding copy and the localized Supertonic pronunciation. [L7 evidence](LOCALIZATION_PHASE_L7_REPORT.md)

## Recording decisions in Phase L8

Use the stable key and locale for each finding. Record the platform, build, scenario, reviewer interpretation, wording and rationale, and a sanitized evidence reference. Confirm high-priority alerts with a second reviewer and link the accepted review. The register `scripts/i18n-review.json` protects approved translations by exact value hash. Keep real names and recordings in the approved evidence channel. The five translations ship available without this review (user decision, 2026-12-09), so a review now corrects released wording rather than gating it; wording problems commanders report are handled the same way. The regional speech accent checks remain pending. [Contribution workflow](LOCALIZATION_CONTRIBUTION_WORKFLOW.md)
