# Game terminology architecture

The registry is a presentation layer over the existing FrameShift game references. Its lookup key is the category plus the canonical Frontier ID or journal identifier. Each entry supplies an English name, source, aliases and optional localized names with a verification status. Renderer code keeps its original IDs, dimensional values and source records for gameplay and persistence. The source manifest and generated resource declare schema 1 and terminology version 1.0.0.

## Data flow

1. The registry combines the shipyard and outfitting rows with the existing ship fitting, commodity, material, engineering, exploration and Powerplay references.
2. The importer selects localized labels from the pinned EDDI resources. Existing material and commodity rows join on their game symbols. Bounded classification vocabularies use the upstream enumeration keys.
3. Rust can read the original observation and preceding file header from the accepted journal database. Webviews request evidence only for records they display.
4. The resolver returns the label, original ID, canonical ID when established, resolution status and dictionary source when applicable. Callers pass the application locale explicitly. The speech adapter takes the independently resolved speech locale.

## Resolution and search

The order is a valid observation of the requested entity in the exact requested locale, approved dictionary name, verified English name, an existing fallback provided by the caller, then a readable form of the ID. Ambiguous aliases have no canonical result. An unknown ID still allows same-observation evidence. Suspicious, oversized or empty label values fail validation before render. Plain text flows through React's text rendering.

The identity normalizer handles category-specific Frontier wrappers, Codex symbols, numeric IDs, defined legacy aliases and case-sensitive stellar class codes. Search indexes are built on demand per category and locale. Results rank exact identities, exact names or aliases, prefixes and then substrings. English and the active locale are indexed together. Latin diacritics can be omitted for search. Cyrillic marks and script distinctions are preserved. Result IDs distinguish equipment variants with shared names. Display sorting uses Intl collation with a stable canonical tiebreaker.

## Journal evidence

The read command uses indexed accepted rows and the exact source ID, timestamp and byte position already retained by FrameShift evidence. A valid header must precede the event in the same file. Each batch queries headers once per source. Duplicate positions, unsupported headers, Legacy 3.x sessions and missing or malformed localized fields are ineligible. A later unknown header terminates applicability of earlier metadata. Generic or European Portuguese locale hints are ineligible for Brazilian Portuguese terms.

The allowlist covers ScanOrganic genus, species and variants, location and docking classifications, ship class fields on supported events, and material pickups. App surfaces consume that evidence for Explorer biology, Exobiology Tracker, Command dashboard and material pickup notices. Companion-file markets, flattened Tactical HUD rows and labels with only legacy provenance use the fallback rules. Historical raw data, source observations and replay IDs remain available through their original data paths. Snapshots and SQLite schemas use the existing formats.

## Runtime boundaries

Registry lookups run offline. Webviews share the same bundled terminology resource. Journal queries use the replay or recorded database selected by the existing desktop runtime. User and NPC names, ship custom names, system and body names and station names retain their recorded values. Native HUD templates, notice prose and non-English speech script execution are tracked in the following localization phases.

[Sources](LOCALIZATION_TERMINOLOGY_SOURCES.md) · [Inventory](LOCALIZATION_TERMINOLOGY_INVENTORY.md) · [Coverage](LOCALIZATION_TERMINOLOGY_COVERAGE.md)
