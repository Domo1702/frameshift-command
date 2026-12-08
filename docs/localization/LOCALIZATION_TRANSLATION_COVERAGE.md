# Localization translation coverage

## Phase L8 current coverage

Run `npm run i18n:coverage` for current results or add `-- --json` for locale and namespace details. A semantic family counts once when all required plural forms are present. Physical strings count each form. In each pack, 3,946 of 3,946 families are complete. There are zero missing, invalid, untranslated or obsolete entries.

| Locale | Physical strings | Overlay families | Notification families | Speech families | Intentional identical |
| --- | ---: | ---: | ---: | ---: | ---: |
| en-GB | 3954 | 479 | 168 | 123 | 0 |
| de-DE | 3954 | 479 | 168 | 123 | 70 |
| fr-FR | 3962 | 479 | 168 | 123 | 117 |
| es-ES | 3962 | 479 | 168 | 123 | 47 |
| ru-RU | 3970 | 479 | 168 | 123 | 27 |
| pt-BR | 3970 | 479 | 168 | 123 | 49 |

Game entity coverage, residual runtime copy and linguistic readiness have separate evidence. [Terminology coverage](LOCALIZATION_TERMINOLOGY_COVERAGE.md) · [Translation issues](LOCALIZATION_TRANSLATION_ISSUES.md) · [Native-speaker review](LOCALIZATION_NATIVE_SPEAKER_REVIEW.md)

## L5 resource validation and runtime coverage

The strict audit reports **3,867 complete semantic messages in each of the
six packs**, including **479 overlay** and **168 notification** messages.
The English pack and all five Preview translations contain every required
variant. English fallback earns no non-English coverage credit.

| Locale | Required | Complete | Missing | Invalid | Untranslated |
| --- | ---: | ---: | ---: | ---: | ---: |
| en-GB | 3867 | 3867 | 0 | 0 | 0 |
| de-DE | 3867 | 3867 | 0 | 0 | 0 |
| fr-FR | 3867 | 3867 | 0 | 0 | 0 |
| es-ES | 3867 | 3867 | 0 | 0 | 0 |
| ru-RU | 3867 | 3867 | 0 | 0 | 0 |
| pt-BR | 3867 | 3867 | 0 | 0 | 0 |

All six locales can render the migrated captions, tracker messages and
structured visual notices. Live HUD headings and selected notice content
also use the shared bundles. Remaining runtime copy, terminology fallbacks,
linguistic review and platform acceptance are tracked separately.
[Runtime scope](LOCALIZATION_OVERLAY_INVENTORY.md) · [Remaining issues](LOCALIZATION_TRANSLATION_ISSUES.md)

## Phase L4 baseline

## Resource counting and review status

Each semantic message counts once regardless of the number of plural variants. A complete message has a nonempty, structurally valid value and all applicable forms. English fallback earns no translated credit. The validator shows English-equivalent values separately and accepts only documented language-independent terms, grammatical cognates or placeholder and unit-only labels.

| Locale | Required | Complete | Missing | Invalid | English carryovers | Intentional identical | Structural coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| en-GB | 3679 | 3679 | 0 | 0 | 0 | 0 | 100.00% |
| de-DE | 3679 | 3679 | 0 | 0 | 0 | 70 | 100.00% |
| fr-FR | 3679 | 3679 | 0 | 0 | 0 | 117 | 100.00% |
| es-ES | 3679 | 3679 | 0 | 0 | 0 | 47 | 100.00% |
| ru-RU | 3679 | 3679 | 0 | 0 | 0 | 27 | 100.00% |
| pt-BR | 3679 | 3679 | 0 | 0 | 0 | 49 | 100.00% |

## Namespace coverage

| Namespace | en-GB | de-DE | fr-FR | es-ES | ru-RU | pt-BR |
| --- | --- | --- | --- | --- | --- | --- |
| combat | 236 / 236 | 236 / 236 | 236 / 236 | 236 / 236 | 236 / 236 | 236 / 236 |
| commander | 320 / 320 | 320 / 320 | 320 / 320 | 320 / 320 | 320 / 320 | 320 / 320 |
| common | 166 / 166 | 166 / 166 | 166 / 166 | 166 / 166 | 166 / 166 | 166 / 166 |
| dashboard | 128 / 128 | 128 / 128 | 128 / 128 | 128 / 128 | 128 / 128 | 128 / 128 |
| engineering | 367 / 367 | 367 / 367 | 367 / 367 | 367 / 367 | 367 / 367 | 367 / 367 |
| errors | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 |
| exobiology | 96 / 96 | 96 / 96 | 96 / 96 | 96 / 96 | 96 / 96 | 96 / 96 |
| exploration | 573 / 573 | 573 / 573 | 573 / 573 | 573 / 573 | 573 / 573 | 573 / 573 |
| mining | 296 / 296 | 296 / 296 | 296 / 296 | 296 / 296 | 296 / 296 | 296 / 296 |
| navigation | 164 / 164 | 164 / 164 | 164 / 164 | 164 / 164 | 164 / 164 | 164 / 164 |
| notifications | 130 / 130 | 130 / 130 | 130 / 130 | 130 / 130 | 130 / 130 | 130 / 130 |
| overlay | 329 / 329 | 329 / 329 | 329 / 329 | 329 / 329 | 329 / 329 | 329 / 329 |
| powerplay | 271 / 271 | 271 / 271 | 271 / 271 | 271 / 271 | 271 / 271 | 271 / 271 |
| settings | 273 / 273 | 273 / 273 | 273 / 273 | 273 / 273 | 273 / 273 | 273 / 273 |
| speech | 49 / 49 | 49 / 49 | 49 / 49 | 49 / 49 | 49 / 49 | 49 / 49 |
| trade | 273 / 273 | 273 / 273 | 273 / 273 | 273 / 273 | 273 / 273 | 273 / 273 |

This audit covers 3,679 logical messages in 16 namespaces. The English master contains 3,687 physical leaves. The five packs are automatically validated, with native-speaker review still pending. These totals count bundled templates. Remaining native overlays, alerts, and speech activation are recorded separately.

Reproduce with npm run localization:audit -- --packs-only --details --check-packs. Use npm run terminology:coverage for the independent L3 dictionary. [Language packs](LOCALIZATION_LANGUAGE_PACKS.md) · [Remaining work](LOCALIZATION_TRANSLATION_ISSUES.md)

## L2 baseline

## English catalogue

The English master contains **3,661 logical message families** and **3,669 JSON message leaves**. The baseline had 33 families and 34 leaves. A plural family counts once even when English or another locale has multiple forms.

| Namespace | English logical families |
| --- | ---: |
| combat | 236 |
| commander | 320 |
| common | 166 |
| dashboard | 118 |
| engineering | 367 |
| errors | 8 |
| exobiology | 96 |
| exploration | 572 |
| mining | 296 |
| navigation | 157 |
| notifications | 130 |
| overlay | 329 |
| powerplay | 271 |
| settings | 273 |
| speech | 49 |
| trade | 273 |

## Runtime candidate coverage

The same TypeScript scan found 4,033 occurrences on the L1 working tree and 317 after L2. It reports high-confidence visible JSX and probable indirect copy, with each occurrence counted once. The figures do not represent total application coverage.

Identified means baseline occurrences plus residual occurrences first detected after L2. Migrated means a matching baseline occurrence is absent from the final source scan after extraction. The deferred column counts outstanding frontend data-backed or native-linked paths. Excluded means a reviewed canonical name, system setting or external-contract literal. Remaining includes unreviewed and applicable open candidates. The percentage is migrated divided by identified minus exclusions. The native candidate scan has a different scope and is reported separately.

| Module | Identified | Migrated from scan | Deferred runtime | Excluded | Remaining | Candidate coverage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| combat | 267 | 256 | 0 | 0 | 11 | 95.9% |
| commander | 380 | 356 | 0 | 0 | 24 | 93.7% |
| common | 279 | 167 | 0 | 42 | 70 | 70.5% |
| dashboard | 123 | 121 | 0 | 0 | 2 | 98.4% |
| engineering | 411 | 391 | 0 | 0 | 20 | 95.1% |
| exobiology | 103 | 100 | 0 | 0 | 3 | 97.1% |
| exploration | 656 | 636 | 0 | 1 | 19 | 97.1% |
| mining | 318 | 310 | 0 | 0 | 8 | 97.5% |
| navigation | 161 | 142 | 8 | 0 | 11 | 88.2% |
| notifications | 98 | 87 | 0 | 0 | 11 | 88.8% |
| overlay | 395 | 333 | 17 | 0 | 45 | 84.3% |
| powerplay | 300 | 294 | 0 | 1 | 5 | 98.3% |
| settings | 234 | 230 | 0 | 0 | 4 | 98.3% |
| speech | 5 | 0 | 0 | 0 | 5 | 0.0% |
| trade | 304 | 294 | 0 | 1 | 9 | 97.0% |

The two direct extraction passes recorded 3,670 replacement sites across 91 React source files. The compaction pass converted 158 adjacent render runs into complete interpolation templates. Across retained direct keys, 177 additional call sites reuse a matching key. This repeat-use count includes labels reused in the same component and common actions. Key count is an independent measure.

## Language packs

| Locale | Required logical keys | Present | Missing | Readiness | Obsolete logical keys | Values identical to English |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| en-GB | 3661 | 3661 | 0 | English master | 0 | 0 |
| de-DE | 3661 | 33 | 3628 | Incomplete Preview | 0 | 1 |
| fr-FR | 3661 | 33 | 3628 | Incomplete Preview | 0 | 1 |
| es-ES | 3661 | 33 | 3628 | Incomplete Preview | 0 | 1 |
| ru-RU | 3661 | 33 | 3628 | Incomplete Preview | 0 | 1 |
| pt-BR | 3661 | 33 | 3628 | Incomplete Preview | 0 | 1 |

The retained L1 matching-value entry is not counted as new Preview translation work. New keys were not filled by copying the English pack into other locale directories. The validation suite checks duplicate properties, key validity, placeholders, mandatory plural categories for translated families and Unicode replacement characters.

## Explicit deferred native templates

| English key | English wording | Status |
| --- | --- | --- |
| overlay:nativeWindows.carrier | FrameShift Command — Carrier Companion | Runtime deferred |
| overlay:nativeWindows.discovery | FrameShift Command — Discovery Notification | Runtime deferred |
| overlay:nativeWindows.exobiology | FrameShift Command — Exobiology Tracker | Runtime deferred |
| overlay:nativeWindows.navigation | FrameShift — Navigation guidance | Runtime deferred |
| overlay:nativeWindows.surface | FrameShift Command — Surface Tracker | Runtime deferred |
| errors:native.startupRecovery | FrameShift Command failed to initialize. See database recovery guidance in README. | Runtime deferred |
| errors:native.renderingStopped | FrameShift Command — renderer stopped; close and reopen the app | Runtime deferred |
| errors:native.hudRuntimeMissing | Tactical HUD runtime binary is missing from this FrameShift build | Runtime deferred |
| errors:native.hudCompositionLost | Renderer lost the composition surface | Runtime deferred |
| notifications:operations | Heat, attacks, interdiction evidence, combat rewards, cargo and prospector details | Extracted title and detail keys. Typed hull details run today. Other detail writers retain compatible English payloads. |

See the [source inventory](LOCALIZATION_STRING_INVENTORY.md) and [remaining-string report](LOCALIZATION_HARDCODED_STRING_REPORT.md).

## L7 evidence

All six resources pass the catalogue and terminology audits with 123 speech templates per locale. Preview UI coverage and native sign-off are tracked independently. [L7 language matrix](LOCALIZATION_PHASE_L7_REPORT.md)
