# FrameShift 2.0.0 Phase L4 completion report

## 1. Executive summary

All five additional Preview packs cover the complete English master of
3,679 semantic messages across 16 namespaces. The browser and packaged
Windows app switched languages through the existing locale session.
Resource validation is complete. Native-speaker review and full platform
acceptance remain open, so overall Phase L4 acceptance is partial.

## 2. Repository and branch

Work is on branch 2.0.0 at 35d0a49, zero commits apart from the local
origin/2.0.0 tracking ref. L0–L3 changes and L4 work remain in the working
tree for review.

## 3. Phase L3 findings incorporated

Application copy uses the same canonical game terminology resolver. Entity
provenance, eligible journal evidence and localized selection remain at
the L3 boundary. Coverage gaps in the game dictionary keep the established
fallback. [L3 coverage](LOCALIZATION_TERMINOLOGY_COVERAGE.md)

## 4. Architecture

The five packs use the existing typed i18next namespaces, bundled resources,
one locale session, stable Preview gating and independent voice settings.
The English pack remains authoritative. Local draft generation added no
runtime dependency or external service.

## 5. Files created

Added 45 previously absent locale namespace files, the semantic validation
module and the L4 language-pack, quality, issues, native-speaker review and
execution documents.

## 6. Files modified

Expanded the 35 starter namespace files. Updated the relevant English
dashboard, exploration, navigation and overlay templates, shell, dashboard
and favorite presentation, locale formatters, the existing localization
audit, Vitest and Playwright localization checks, and localization guides.

## 7. English master validation

The audit checked every namespace, placeholder, applicable plural variant
and resource structure. L4 added eight system-card labels and seven shell
labels for journal status, unavailable credits and the footer. Six complete
accessibility messages replace three composed ones. A stale voice-registration
instruction was removed from the SteamVR help. The audit found zero candidate
obsolete component keys.

## 8. Required semantic messages

Each locale has 3,679 required semantic messages. The English master has
3,687 physical string leaves because plural forms count together.

## 9. Coverage by language

| Locale | Required | Complete | Missing | Invalid | Coverage | Review |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| en-GB | 3,679 | 3,679 | 0 | 0 | 100% | Authoritative master |
| de-DE | 3,679 | 3,679 | 0 | 0 | 100% | Preview, native-speaker review pending |
| fr-FR | 3,679 | 3,679 | 0 | 0 | 100% | Preview, native-speaker review pending |
| es-ES | 3,679 | 3,679 | 0 | 0 | 100% | Preview, native-speaker review pending |
| ru-RU | 3,679 | 3,679 | 0 | 0 | 100% | Preview, native-speaker review pending |
| pt-BR | 3,679 | 3,679 | 0 | 0 | 100% | Preview, native-speaker review pending |

## 10. Coverage by namespace

[The coverage matrix](LOCALIZATION_TRANSLATION_COVERAGE.md) reports all 16
namespace totals for each language. English fallback earns no coverage
credit. Intentional identical labels include documented cognates, brand
names, technical tokens and unit-only strings. Resource coverage is the
number of complete semantic messages divided by the English total. Each
cell shows complete messages over required messages.

| Namespace | en-GB | de-DE | fr-FR | es-ES | ru-RU | pt-BR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| combat | 236/236 | 236/236 | 236/236 | 236/236 | 236/236 | 236/236 |
| commander | 320/320 | 320/320 | 320/320 | 320/320 | 320/320 | 320/320 |
| common | 166/166 | 166/166 | 166/166 | 166/166 | 166/166 | 166/166 |
| dashboard | 128/128 | 128/128 | 128/128 | 128/128 | 128/128 | 128/128 |
| engineering | 367/367 | 367/367 | 367/367 | 367/367 | 367/367 | 367/367 |
| errors | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 |
| exobiology | 96/96 | 96/96 | 96/96 | 96/96 | 96/96 | 96/96 |
| exploration | 573/573 | 573/573 | 573/573 | 573/573 | 573/573 | 573/573 |
| mining | 296/296 | 296/296 | 296/296 | 296/296 | 296/296 | 296/296 |
| navigation | 164/164 | 164/164 | 164/164 | 164/164 | 164/164 | 164/164 |
| notifications | 130/130 | 130/130 | 130/130 | 130/130 | 130/130 | 130/130 |
| overlay | 329/329 | 329/329 | 329/329 | 329/329 | 329/329 | 329/329 |
| powerplay | 271/271 | 271/271 | 271/271 | 271/271 | 271/271 | 271/271 |
| settings | 273/273 | 273/273 | 273/273 | 273/273 | 273/273 | 273/273 |
| speech | 49/49 | 49/49 | 49/49 | 49/49 | 49/49 | 49/49 |
| trade | 273/273 | 273/273 | 273/273 | 273/273 | 273/273 | 273/273 |

## 11. German

Reviewed shell and settings wording, labels for ship hull and equipment,
complete favorite actions and plural labels. Compound terms, cases and
dense HUD copy remain in the native-speaker review queue.

## 12. French

Reviewed alert evidence, complete accessible actions and the material
trade flow. Verified that French and English search terms retain the same
material identity after a language switch.

## 13. European Spanish

Reviewed Spain-oriented navigation and controls, including Ajustes, and
the context of combat and route wording. Dialect review of the remaining
drafts is open.

## 14. Russian

Reviewed count forms, Cyrillic shell and dashboard, accessibility and
critical alert wording. The packaged WebView rendered the Russian
language selector and settings panel. Review case agreement with dynamic
game names and pronunciation.

## 15. Brazilian Portuguese

Reviewed Brazilian settings vocabulary, language guidance, core speech
templates and explicit zero cases. Long help copy and game vocabulary
need regional linguistic review.

## 16. Terminology consistency

The L3 registry still owns game entity names. The L4 language packs use
localized UI phrases with canonical identifiers and captured names in
structured arguments. Terminology regression tests passed as part of Vitest.

## 17. Outstanding terminology gaps

Missing ship, module, variant, recipe and other L3 dictionary labels use
the existing fallback. The [L3 glossary](LOCALIZATION_TERMINOLOGY_GLOSSARY.md)
and [coverage](LOCALIZATION_TERMINOLOGY_COVERAGE.md) carry this queue.

## 18. Interpolation validation

All translated templates retain the required argument names and occurrence
counts. Plain and typed message rendering, fallback and argument integrity
were exercised in tests. No invalid templates were reported.

## 19. Pluralization validation

Eight families cover applicable CLDR count categories. The Russian test
exercises zero, singular, few, many, million and fractional quantities.
Brazilian Portuguese also supplies explicit zero forms.

## 20. Runtime switching

The browser switched through all six locales after going offline, with no
further network requests during switching. Native WebView2 changed the main
window and Surface Tracker in place through the existing revision stream.

## 21. Settings persistence

The browser reload preserved the selected locale. Restarting the Windows
Preview restored the manual Russian application setting and independent
English speech preference.

## 22. Automatic detection

The Windows Preview opened in OS-follow mode. With follow-game enabled,
appending a synthetic Russian journal header after a French one switched
the open tracker to Russian. The source fixture remained byte-identical
to the written test data.

## 23. Locale-aware formatting

Dashboard population and coordinate readouts use the current locale.
The shell renders the credit balance with the selected locale in the five
additional packs and translates the unavailable-balance label.
Coordinates retain two fractional places, without thousands separators.
Tests cover the existing distance, number, units, percentage and date
formatters across all six locales.

## 24. Localized search

The browser verified that both Iron and Fer locate the same material
after a live locale change. The iron and zinc trade selections and the
quantity calculation remained intact.

## 25. Accessibility

Expanded the localized control labels. System and station favorite actions
and system bookmarks have complete, independently inflected accessible
names. Native settings preserve language names and stable selector values.

## 26. Overlay resources

All 329 logical overlay messages have values in all six packs. Existing
localized webview behavior was exercised. The legacy native compositor
rendering boundary is part of L5.

## 27. Notification resources

All 130 logical notification messages have values in all six packs.
Editorial review covered selected urgency, confirmation and reward wording.
Remaining native and historical render paths follow the L5 handoff.

## 28. Supertonic resources

All 49 English speech template keys have counterparts in each pack. The
first existing hull translation was retained. Editorial work supplies all
supplementary spoken templates with named arguments preserved.

## 29. English Supertonic regression

The existing English templates, worker and queue are still used. Windows
native and Rust tests verify the capability gate and independent speech
locale choice. English model inference and listening remain manual checks.

## 30. Layout

The Russian packaged settings capture was inspected at its native test
window size. Cyrillic labels and wrapped category names were readable.
The final copy review corrected the branded header and Preview badge
where the draft had translated the brand and mistaken Preview for forecast.
The final shell update localized the displayed journal status and missing
credit balance and corrected the machine-drafted footer labels.

## 31. Unicode and fonts

The strict audit accepted UTF-8 and Unicode across all six packs. The
Windows WebView displayed Cyrillic and Latin diacritics in the exercised
screens. Browser tests also cover the app's pseudo-localized controls.
Linux font and compositor verification remains open.

## 32. Translation quality

A pinned offline draft model was followed by source and context review for
representative UI, high-priority alerts, speech, plural families and labels.
[Detailed methodology and findings](LOCALIZATION_TRANSLATION_QUALITY_REPORT.md)

## 33. Native-speaker review

All five packs remain Preview. Native-speaker sign-off and second review for
critical gameplay warnings are pending.
[Reviewer workflow](LOCALIZATION_NATIVE_SPEAKER_REVIEW.md)

## 34. Frontend tests

TypeScript checking, ESLint and all 4,518 Vitest tests across 123 files
passed on the final shell code. The strict language audit and terminology
registry validation passed. A disposable malformed-pack fixture verified
rejection of duplicate keys, added interpolation arguments, missing Russian
plural forms, English carryover and unsafe Unicode.

## 35. Rust tests

The Windows all-features harness passed 435 tests, with 13 existing ignored
tests. Rust formatting and offline release Clippy with all features and all
targets passed.

## 36. Integration and regression

All 275 Playwright regressions passed in 3.0 minutes on the final code,
including the five localization scenarios. The focused run also passed
all five. The broad suite exercised dashboard, intelligence, alerts,
settings, voice controls and the existing desktop browser fixtures.
An earlier run overlapped a Tauri build. Regeneration of the demo-state
fixture reloaded Vite during UI tests, so subsequent browser runs used
an isolated server after the builds had finished.

## 37. Windows

The rebuilt Windows Preview switched the main WebView and the Surface
Tracker through all six locales. The test verified OS-follow startup,
read-only game-language detection, persisted preferences, independent
speech selection and the Russian journal status and credit placeholder.
The packaged Elite Intel smoke passed with a synthetic local socket and
journals, including Preview update isolation, overlay window lifecycle and
settings persistence. Live Elite Intel and installer execution remain open.

## 38. Linux

Native Linux execution, packaging, WebKitGTK and audible Supertonic checks
remain open. The browser ran its simulated Linux settings scenario, and
portable resource and locale logic ran on this Windows workstation.

## 39. Build and packaging

Dependency inventory, the production and Preview frontend builds, and the
combined Windows MSVC Tauri build passed. One x64 NSIS Preview installer
contains all six locale packs. The packaged WebView runs from the local
Tauri application origin. The browser also switched all locales offline.

FrameShift Command Preview 2.0.0-rc.1 x64 contains 69,381,783 bytes.
Its SHA-256 is `ea21f442a1a90c07f50dfe5c7c3fe7da0f59be8f49eb87c9281d044b106bf105`.
The executable was run from a staging directory. Clean installation,
upgrade and uninstall acceptance require a separate profile.

## 40. Performance

Compared the retained L3 Preview bundle and the final L4 Preview bundle on
the same Windows workstation with Microsoft Edge 158 and a loopback static
server. One warm-up preceded seven interleaved runs per build. Main entry
waited for the navigation on the initial dashboard. The overlay timing
ended when the Surface Tracker heading rendered in a new tab in the same
context. Heap size is Edge's main-window JavaScript sample at startup.

| Measure | L3 | L4 |
| --- | ---: | ---: |
| Entry JavaScript, raw bytes | 2,890,955 | 3,996,137 |
| Entry JavaScript, gzip bytes | 667,853 | 1,006,923 |
| Main window startup, median | 256.7 ms | 265.2 ms |
| Existing overlay open, median | 191.5 ms | 212.6 ms |
| Main startup JavaScript heap, median | 17,391,939 bytes | 18,438,342 bytes |

The entry chunk grew by 339,070 gzip bytes. From the Language & Voice
settings, switching offline from English to German took a median 15.8 ms in
the main window and 17.2 ms for the already-open overlay. All seven switches
made zero network requests. These measurements cover the bundled browser
rendering path on one host. The full UI tests cover behavior on dashboard,
table and telemetry surfaces. Native cold-start timing, telemetry throughput,
large-table timing and Linux performance remain unmeasured.

## 41. Known limitations

Review remains necessary for draft grammar and regional terminology. The
source scan retains 317 frontend and 474 native candidates, which include
internal data, already classified exclusions and unintegrated presentation.
Those counts are separate from translated catalogue coverage.

## 42. Outstanding translation issues

[Issue inventory](LOCALIZATION_TRANSLATION_ISSUES.md) tracks the five review
queues, specific source candidates, remaining terminology and platform checks.

## 43. Outstanding runtime integrations

L5 owns remaining native HUD and alert rendering. L6 owns multilingual
Supertonic inference, spoken normalization and playback. The language
preference and translated resources are available for both phases.

## 44. Outstanding manual acceptance

Complete native-speaker review, critical second review, game terminology
confirmation, Linux platform checks and installation or upgrade acceptance.
Conduct audible speech and pronunciation checks with the relevant model.

## 45. Documentation

The localization directory contains the L4 language packs guide, coverage
matrix, translation issue inventory, quality report, reviewer guide,
updated architecture and related runtime documents, and this report.

## 46. Phase L5 readiness

| Component | Resource state | Runtime state | Evidence | Remaining phase |
| --- | --- | --- | --- | --- |
| Desktop interface | 100% in the audited catalogue | Integrated on migrated surfaces | Browser, Windows WebView2 and unit tests | Native-speaker review and L7 platform acceptance |
| Game terminology | L3 registry validated, with documented name gaps | Active canonical lookup and fallback | Registry and search regression tests | L3 maintenance and L7 confirmation in game |
| Overlays | 329 messages per locale | Localized WebViews active | Browser and Windows Surface Tracker | L5 native rendering |
| Notifications | 130 messages per locale | Existing migrated paths active | Automated presentation regressions | L5 native and historical render paths |
| Supertonic | 49 templates per locale | English worker active, five supplemental catalogues gated | Template, capability, routing and speech preference tests | L6 multilingual playback and model verification |
| Cross-platform acceptance | All six packs bundled in the Windows Preview | Native Windows run exercised | Windows WebView2 and browser platform simulation | L7 Linux and installer acceptance |

The overlay and notification catalogues are ready for L5 integration. The
five speech catalogues are ready for L6 template review. L5 implementation
has not started.
