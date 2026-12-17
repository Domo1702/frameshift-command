# Terminology maintenance

Phase L8 runs the existing canonical entity, locale and provenance validator with `npm run i18n:terminology`. Use `-- --json` for category counts and provenance. The approved EDDI subset remains pinned, with its source manifest, attribution and licence maintained alongside the catalogue. Review terms and stable IDs before importing a new source revision. [Tooling](LOCALIZATION_TRANSLATION_TOOLING.md)

## Add or update an entity

1. Verify the category and raw identifier against a supported game version and the existing FrameShift reference. Add authoritative entity data to its existing owner. Avoid copying a full gameplay dataset into terminology.
2. Add verified legacy aliases where callers have saved historical forms. Mark aliases as deprecated when consumers should migrate to another canonical key, while keeping them resolvable. Use a typed category and retain ambiguity where a name or symbol identifies several variants.
3. Append names from a source whose license permits the intended reuse. Ensure each locale has explicit provenance and verification status. Recheck the existing approved wording and flag conflicting sources for review. Same-language game observations are authoritative for the local record.
4. Run the terminology coverage and test commands, then review the resulting source counts and candidate collisions. Verify the labels through their normal application paths.

## Refresh the EDDI snapshot

Obtain the exact upstream files listed in eddi-source.json: the RESX files from `DataDefinitions/Properties/` and the C# source `DataDefinitions/ModuleDefinitions.cs`, which maps journal module symbols to EDDI's module kinds. Put them in one directory and preserve their original bytes so Git blob SHA-1 validation succeeds. The import tool takes that directory as input. It has no network access code.

    node scripts/import-terminology.mjs <resx-dir> --dry-run
    node scripts/import-terminology.mjs <resx-dir> --write
    node scripts/import-terminology.mjs <resx-dir> --check
    npm run terminology:coverage
    npm run terminology:coverage -- --glossary
    npm test -- src/localization/terminology/terminology.test.ts

Update the revision, source blob hashes and terminology version before importing from a new revision. Compare additions, removals and changed source labels in the dry run and review the generated resource diff. Resolve conflicting translations and spelling changes explicitly before committing the reviewed snapshot. Source updates modify the generated EDDI file only. Separately reviewed records should take precedence over a future generated import.

Field order and byte output are deterministic. npm run terminology:coverage checks IDs, provenance, aliases, metadata, source binding and label validity, then emits per-category and locale results. The import report counts missing and updated source labels independently of approved runtime coverage. Unknown identifiers remain supported by the resolver and may be reported by pooled counts without including private identifiers or event content.
