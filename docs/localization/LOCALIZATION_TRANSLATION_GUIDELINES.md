# Translation guidelines and contribution workflow

Phase L4 uses structured machine-assisted Preview drafts and editorial
review of representative contexts. The audit checks placeholder and
plural contracts independently of linguistic review. Record any natural
English-equivalent labels as narrow documented exceptions after checking
the context. [Quality review](LOCALIZATION_TRANSLATION_QUALITY_REPORT.md)
· [Native-speaker review](LOCALIZATION_NATIVE_SPEAKER_REVIEW.md)

Use the [game terminology glossary](LOCALIZATION_TERMINOLOGY_GLOSSARY.md) for
names and approved alternatives. Keep Commander, custom ship, station, system
and body names as supplied. Preserve game codes in translator metadata. Review
case, number and gender in the complete sentence and record the game version
when confirming an observation. Select verified standalone labels for tables
and choices. Discuss wording disagreements before changing the approved entry.

## Source and contributor packet

Use the [English master guide](LOCALIZATION_ENGLISH_MASTER_PACK.md), [coverage report](LOCALIZATION_TRANSLATION_COVERAGE.md), and current English JSON package together. Preview authors can supply partially completed namespaces without adding duplicate English entries. Once a language supplies a plural family, include every CLDR category that language requires. Keep existing L1 Preview strings when expanding the catalogue.

English `en-GB` is the schema and source text. The application version pins each language catalogue and terminology revision. Keep app copy, speech, game terminology and authored help as separate namespaces or documents. The visible unit label, command display label and spoken form can have different constraints. Share exact strings through common keys only when meaning and future ownership are shared. Use stable feature-first names such as `overlay.exobiology.samples.remaining` and preserve named parameters. Prefer a single whole sentence with a translator note for each optional variant, count or irregular grammar. Keep keys, placeholders, units, canonical IDs, Markdown links and semantic formatting intact.

Give translators a UTF-8 JSON packet for the requested locale with the English resources, locale metadata, placeholder glossary, game terminology evidence, screenshot context and length limits. Include a short change list and completeness report. Translators can use a plain text editor or a JSON editor. A contribution supplies locale, English schema revision, affected files/keys, terminology evidence and reviewer details. Use a sanitized sample screen and fixture rather than live commander data. Include how to view pseudo-localization, regional register, punctuation, concise overlay forms and spoken samples.

Repository policy puts private development on `2.0.0`, stable private source on `master`, and the public releases repository on distribution duty. Keep versioned reviewed translations in the private source. If maintainers approve a public translation intake surface, export only the approved translation packet to it and import reviewed locale diffs into the private branch. Email/file intake or an opt-in translation-only repository can support contributions without private access. Avoid creating a parallel code source or using the updater feed as a translation development branch. Before public export, check that strings, references, screenshots and game terminology are cleared for publication.

## Authoring checklist

- Match game observations only after verifying the locale, current game version and canonical entity identity. Record provenance at the glossary entry and use the English fallback for unresolved official terms.
- Keep critical warnings accurate and direct. Preserve the difference between confirmed, pending, inferred and estimated. Keep scope, priority, units and digits.
- Avoid concatenation. Give translators reorderable placeholders with types and sample values. Keep a separate speech template where symbols, capitalization, abbreviations or short labels would sound unnatural.
- Use locale-specific autonyms and regional forms. Review the intended register with native-speaking Elite players, including Brazilian Portuguese and Russian.
- Treat ordinary user names and place names as argument content. Keep curated proper nouns an explicit glossary decision. Technical logs and machine values remain useful in their existing forms.
- Do not use raw HTML from catalogue values. Prefer text, limited structured formatting with whitelisted components, or Markdown documents with checked links. Compare explicit allowed placeholders and tags against the English schema.
- Review product-owned English text that legitimately remains identical, such as a trademark or shared unit, and document the per-key exception. Unreviewed generated translations stay draft.

## L1 validation and future CI coverage

| Check | Rule |
| --- | --- |
| Syntax and schema | `src/localization/catalogues.test.ts` validates the starter catalogues, duplicate JSON keys, namespace paths, key shapes, placeholders, empty values and locale plural completeness. |
| Placeholders | Compare required named placeholders and declared types across variants. Accept reordering. Reject missing/extra arguments, unbalanced syntax and unsupported tags/formatting. |
| Plurals | Validate logical families against `Intl.PluralRules` plus the pinned CLDR parity fixture. Check numeric domains and locale-specific category requirements, with Russian integer/fraction boundaries, Portuguese and French 0, and large-count exceptions where applicable. |
| Untranslated text | Detect identical normalized English values and placeholders using an approved allowlist. Report by locale/namespace/criticality. |
| Terminology and speech | Validate canonical ID coverage for required surfaces, duplicates/collisions, provenance fields and exact allowed Supertonic codes. Check localized short forms, byte ceilings and allowed form/type per native or speech template. |
| Hardcoded copy | Use TypeScript AST analysis for JSX children, display/aria attributes and known message surfaces. Add targeted probes for Rust user-facing constructors, templates, events and native package metadata. Exclude machine strings/tests and use narrow reviewed suppressions for ambiguous domain labels. Start with a baseline for existing strings and enforce newly introduced UI copy. |
| Cross-runtime coverage | Compare generated native/JS message IDs, argument types, fallback bundles and render results for shared fixtures. Check NSIS/custom help names and per-release indices where relevant. |

Generate progress by namespace and locale with missing, draft, source-changed, reviewed, terminology-unverified and blocking states. Report missing lookup usage locally without sending phrases or inputs to a third party. An English meaning/arguments change invalidates prior review for the affected keys and dependencies.

L1 enables an accented, expanded development view with `?pseudoLocale=1`. The Russian preview exercises Cyrillic with the real starter pack. Preserve interpolation tokens, game IDs, markup, structured punctuation and numbers. Exercise nav, filters, settings, minimum width, overlays and toasts, font fallback and screen reader pronunciation. Pseudo-localization is an engineering mode independent of the public six-language list.

Release readiness requires green validators, required keys and critical terminology reviewed, app/overlay/native smoke coverage, voice listening sign-off, package provenance, and explicit handling for any optional remaining English. A native speaker reviews each non-English pack and a second reviewer signs critical gameplay warnings. Use [the test plan](LOCALIZATION_TEST_PLAN.md) for covered surfaces. Keep translator credits, values, evidence and review results versioned with the source.
