# Localization tooling

Run from the checkout using Node 24 and `npm ci`. The commands use the bundled resources and run without a translation service.

| Command | Result |
| --- | --- |
| `npm run i18n:validate` | Validates catalogue structure, UTF-8, duplicate keys, arguments, plural forms, review records and namespace registration. |
| `npm run i18n:coverage` | Shows physical strings, semantic families, missing and invalid values, English copies and accepted identical values. |
| `npm run i18n:missing` | Lists missing and untranslated keys. |
| `npm run i18n:unused` | Lists possible unused generated component keys for manual review. |
| `npm run i18n:hardcoded` | Fails on new direct JSX copy and visible JSX attributes. `-- --details` includes the TS and native review inventory. |
| `npm run i18n:terminology` | Checks the EDDI dataset, canonical entries and provenance. `-- --json` includes category coverage. |
| `npm run i18n:speech` | Checks speech resources, six model codes, literal Rust keys and active provider wiring. |
| `npm run i18n:changes -- --base <commit>` | Reports additions, removals, wording, punctuation/spacing, arguments, plural forms and changed translator context. |
| `npm run i18n:export -- --locale fr-FR --namespace overlay --output fr-overlay.json` | Exports data-only JSON for one locale and namespace. |
| `npm run i18n:import -- --input fr-overlay.json` | Dry-run validation with a per-key before/after report. Add `--patch fr-overlay.patch` to create an unapplied Git patch. |
| `npm run i18n:check` | Runs catalogue, hardcoded, terminology and speech gates. |
| `npm run i18n:speech:accept` | Runs real Supertonic inference with explicit existing assets. [Prerequisites](LOCALIZATION_SUPERTONIC_MAINTENANCE.md) |

Use `-- --json` for JSON reports. Scope catalogue reports with `-- --locale de-DE --namespace speech`. Use `node scripts/i18n.mjs` with the corresponding subcommand when a clean stdout JSON stream is needed. A validation finding exits with 1. An invalid invocation, unreadable input or refused contribution exits with 2. Coverage and unused inventory are informational and complete with 0. Run the contribution regression tests with `node --test scripts/i18n.test.mjs`.

The six literal JSX exceptions match the exact file, display kind, normalized text and count. Three are existing copy to translate with surrounding context (`required`, `stops`, `Power:`). Two are game names (Tritium and Zachary Hudson), and `compact` selects a component variant. Review every proposed exception. The inventory includes configuration, native alerts/captions and errors whose destination requires tracing. Logs, protocol keys, identifiers, tested data and technical tokens have different consumers. [Remaining issues](LOCALIZATION_TRANSLATION_ISSUES.md)

For a new string, register a stable semantic key in the English master, add all forms prescribed by `Intl.PluralRules`, pass typed arguments, and add translator context in `scripts/i18n-review.json` when the namespace/key alone is insufficient. Put referenced game terms in the context record, use the canonical resolver from the application, and update the translated resources. Run `i18n:changes` against the previous source commit. Review changes in meaning even when the English edit appears small, and group punctuation and spacing changes by their effect on rendered text or speech.
