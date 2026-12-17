# Phase L4 translation quality

## Provenance and review

The initial drafts were generated locally from the English namespace JSON
with the MIT-licensed Meta M2M100 418M model, using a CTranslate2 conversion
pinned to revision 71ff251591f41fa743595db5577a144460d77296. FrameShift
retained the existing starter translations where applicable. Lexical
post-edits corrected English carryovers and clarified the surrounding
terminology. The model and Python tools stayed in a temporary working
directory. Only English catalogue messages were used for generation. The
translation procedure operated offline once the tooling was retrieved.
[Upstream model and license](https://huggingface.co/facebook/m2m100_418M)
· [Pinned conversion](https://huggingface.co/mydubber-org/m2m100-418M-ct2-int8/tree/71ff251591f41fa743595db5577a144460d77296)

Critical alert and evidence labels, all supplemental speech templates,
plural families, navigation, selected settings instructions and dynamic
accessible names received focused editorial work. The native-speaker review
status remains pending for all five packs.

| Locale | Focused review | Open review |
| --- | --- | --- |
| German | Ship hull labels, compound terms, system details and accessible favorite actions | Tone consistency, noun cases and dense HUD labels |
| French | Evidence wording, materials trade and localized search labels, complete action messages | Gender, typography, syntax and idiom across remaining drafts |
| European Spanish | Navigation and controls use España conventions, including Ajustes and route and combat wording | Dialect consistency across remaining draft phrases |
| Russian | Cyrillic UI examples, inflected counts and native species fallback behavior | Case agreement around recorded names, abbreviations and natural spoken delivery |
| Brazilian Portuguese | Brazilian vocabulary, navigation, audio setup and explicit zero-count forms | Dialect sweep of long help and technical labels, and spoken phrasing |

## Validation and release interpretation

The validator checks UTF-8, nested shapes, duplicate keys, identifier paths,
declared namespaces, whitespace-only values, placeholders, supported template
tokens and plural categories. The resource packs each cover 3,679 semantic
messages. English-equivalent values count only where the validator recognizes
a narrow invariant or a documented locale cognate. Standalone game names
remain under the L3 terminology policy. Formal production approval requires
source-aware review of Preview drafts and context checks on their rendering.

The Windows settings capture exposed incorrect draft wording for the branded
header, the Preview badge and the footer. It also exposed untranslated journal
status and unavailable-credit labels. The corrected copy preserves FrameShift
Command, translates the status and credits at the display boundary and uses
the original status values for live behavior. The preview-only voice status is
visible in the language selector.

The SteamVR status help now points to Virtual reality. The removed
voice-registration instruction referred to an earlier speech integration.
Supertonic keeps the English execution path, and translated speech stays at
the template review stage.

[Coverage methodology](LOCALIZATION_TRANSLATION_COVERAGE.md)
· [Issue inventory](LOCALIZATION_TRANSLATION_ISSUES.md)
· [Executed tests and performance](LOCALIZATION_PHASE_L4_REPORT.md)
