# Elite Dangerous terminology

Phase L3 delivers the first registry, importer and runtime integration. See the
[implemented architecture](LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md),
[source assessment](LOCALIZATION_TERMINOLOGY_SOURCES.md) and
[measured coverage](LOCALIZATION_TERMINOLOGY_COVERAGE.md). The design notes
below still apply to categories and presentation paths awaiting evidence.

## Canonical data and presentation

Maintain a typed lookup keyed by entity kind plus canonical game ID with a versioned per-locale display entry and source or review reference. Store a fallback display only for an understood entity. Keep numeric Frontier IDs, raw journal tokens and existing normalized IDs in data, matching, filtering, integration calls and calculations. Preserve Commander, NPC/player and custom ship names, star/system/body names and station names as supplied. Where the game has a localized ship class, distinguish it from the user's name for that ship. Preserve the existing canonical code or unit on tooltips/details when helpful for comparing with journals.

Lookup order for presentation:

1. A nonempty `_Localised` observation from the same source scope and a compatible, verified game locale.
2. The approved terminology entry for the selected application or speech locale.
3. Approved English entry or the existing English reference/display helper.
4. Unmodified entity display value or canonical ID for unknown entities. Report coverage once per entity/locale, without collecting player identifiers.

Use the supplied text when its source is known to match the selected language. Historical values without locale provenance can keep their legacy display for saved snapshots, with the selected-language glossary preferred during fresh rendering. Do not equate Portuguese regional variants for journal display evidence without review. Keep `_Localised` and canonical values distinct. `journal_fields.rs::label` currently prefers the supplied display field regardless of locale. Some projections already retain both fields, for example `explorer_records.rs`, `current_system.rs`, `inventory.rs`, `missions.rs`, `ships.rs`, `signals.rs`. Other projections such as HUD telemetry and some Rust event strings flatten presentation early. `catalog.ts`, `engineer-planner.ts` and `src/lib/explorer.ts` already accept some game labels or aliases. L3 must trace these uses before replacing filters that may rely on current names.

Extend local search with canonical ID and existing aliases plus labels in the selected locale, and a locale-specific Unicode normalization policy. Preserve the original value alongside indexed variants. Allow useful diacritic-insensitive aliases without collapsing Russian words or treating Cyrillic/Latin lookalikes as identical. Return and filter by canonical IDs, rank exact ID/name ahead of fuzzy aliases, and leave external search APIs and route identifiers stable. Use locale collation only for display ordering, with a deterministic canonical tiebreaker.

## Coverage by evidence

| Terminology categories | Existing evidence and next step |
| --- | --- |
| Ships, manufacturers, modules and weapons | `data/catalog.json`, `shipyard.csv`, `outfitting.csv`, `data/name-sources.json`, `ships.rs`, journal loadout and outfitting. Verify hull/manufacturer distinctions, weapon variants, names tied to game version. |
| Commodities, mining resources and engineering materials | `commodities.json`, `commodity.csv`, `material.csv`, `mining.json`, `inventory.rs`, `mining_intel.rs`, `markets.rs`. Confirm trade vs material alias collisions, mining terms and historical variants. |
| Engineers, recipes and engineering effects | `data/engineer-services.json`, `src/lib/engineers.ts`, `ships.rs` and game engineer UI. Confirm build version, proper names and localized countermeasure/experimental labels. |
| Exobiology species, genera and variants | `data/exobiology-reference.json`, `explorer_records.rs`, `hud_exobiology.rs`, ScanOrganic/Scan evidence. Review variant inflection, taxonomy and confidence wording. |
| Planet/star classes, atmospheres, geological features | `surface_body.rs`, `current_system.rs`, `explorer.rs` and game Scan/System Map evidence. Verify abbreviations, classification labels and units across locales. |
| Government, economy and security, mission types | `current_system.rs`, `companion.rs`, `missions.rs`, `CommandOverview.tsx` and jurisdiction/station/mission journals. Separate canonical token, proper names, faction names and contextual variants. |
| Combat, navigation, Powerplay | `combat_intel.rs`, `alert_rules.rs`, `navigation.rs`, `powerplay.rs`, `data/powerplay-reference.json`. Review rank, merit, interdiction, route, target and mission phrasing against each supported game UI. |

## Source and redistribution assessment

| Source | Coverage, accuracy and maintenance | Reuse position |
| --- | --- | --- |
| Player-local journals plus screenshots/observations from current game UI | Authoritative for the observed game version, locale and context. Incomplete because fields and events differ and some game strings have no journal form. Capture per release and record the game build and source event. | Read journals locally with the existing read-only contract. Public evidence must be sanitized and user-approved. Access to in-game labels and screenshots does not establish a right to redistribute a bulk dictionary. [Frontier Journal manual](https://hosting.zaonce.net/community/journal/v18/Journal_Manual_v18.pdf) · [Frontier media rules](https://forums.frontier.co.uk/threads/elite-dangerous-media-usage-rules.510879/) |
| FrameShift's existing pinned reference data and EDCD FDevIDs | Useful identifiers and English baselines for commodities, modules, materials and ships. Check completeness against live game updates and the existing per-file notices. No comprehensive verified six-language corpus was established. | Preserve source/version notices, check the exact upstream dataset rights before importing new records, and retain Frontier ownership attribution where required. [FDevIDs repository](https://github.com/EDCD/FDevIDs) |
| EDDI and Coriolis | Useful cross-checks for canonical mapping and existing translations where coverage overlaps. Exact meanings, versions and languages vary. Capture source revision and independent in-game evidence. | Inspect per-file origin and licenses. FrameShift already carries EDDI notices for specific assets, and `data/CORIOLIS-LICENSE.md` scopes its code notice to named file types. Neither is blanket permission for third-party game strings. [EDDI](https://github.com/EDCD/EDDI) · [Coriolis](https://github.com/EDCD/coriolis) |
| Elite Dangerous Almanac i18n data | Versioned six-language reference for many outfitting, blueprint, effect, material, commodity, Odyssey equipment and Codex-region keys. Coverage varies by key family and Portuguese is recorded under a generic language tag. Check samples against the current game. | Strong candidate for a pinned, independently reviewed subset. Almanac licenses its own implementation under MIT and documents distinct upstream terms including non-commercial sources and Frontier game prose. Approve provenance and terms per imported subset. [Almanac catalogue coverage](https://github.com/Elite-Dangerous-Almanac/Almanac-Core/wiki/i18n) · [Almanac attributions](https://github.com/Elite-Dangerous-Almanac/Almanac-Core/blob/main/ATTRIBUTIONS.md) |
| EDSY, Canonn, EDSM, Spansh, EliteHub and Inara | Cross-check observed domain facts and newly added entities. Optional provider inputs vary, require consent in existing integrations, and may be stale or English-only. | Use links as evidence and verify reuse rights before bulk import. Existing provider permission is for its documented use. `data/SHIP-CATALOG-NOTICES.md` records a specific EDSY source and CC BY-NC constraints. [EDSY](https://edsy.org/) |
| Native-speaker contributions | Best source for FrameShift-authored contextual copy and checking observed Elite wording. Require release/build, language, canonical ID, contextual evidence, reviewer and confidence. | Establish contribution terms and keep proprietary or unlicensed material out of public translation exports. Label original FrameShift copy accordingly and reserve “official” for verified terminology. |

Native-speaking Elite players should review all non-English terminology, prioritizing equipment name variants, exobiology variants, Powerplay ranks, combat levels, mission/settlement vocabulary, regional Portuguese and inflection in Russian. Flag unresolved translations as `unverified` in staging and ship the documented fallback. Translation maintenance should track new/removed entity IDs per Elite release, validate coverage by surface, and keep local game observations out of the public distribution feed.
