# FrameShift 2.0.0 Phase L3 report

## 1. Executive summary

Phase L3 delivers an offline Elite Dangerous terminology registry, a
deterministic source importer, scoped journal evidence, localized presentation
and search, and the translator glossary. The registry covers 2,424 canonical
entities and carries 3,090 community-verified names across the five
non-English locales. Windows Preview built and passed synthetic desktop checks.
The report records the remaining terminology and platform acceptance.

## 2. Repository and branch

Work is on branch `2.0.0`, based on `35d0a49`. The local branch and its
`origin/2.0.0` tracking ref were zero commits apart in both directions. The
existing L0–L2 working-tree changes and the new L3 work remain uncommitted.

## 3. Phase L2 inputs

L2 supplies the English app catalogue, independent app and speech locales,
typed presentation, Preview locale switching and English speech templates.
The L2 report records remaining app-copy candidates and deferred integrations.
L3 uses a separate game entity vocabulary for names and canonical references.

## 4. Architecture

Category and canonical identifier key every entry. Localized display names
carry provenance and verification status. Journal labels require the original
observation and a compatible preceding header in the same file. Search returns
canonical IDs. UI integrations apply the lookup at render time.
[Implementation architecture](LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md)

## 5. Reused data

The registry references the existing shipyard and outfitting CSVs, fitting
catalogue, commodity and rare commodity rows, materials, mining data, engineer
references, exobiology facts and rules, and Powerplay references.

## 6. New resources

Terminology schema 1 and version 1.0.0 use a pinned EDDI manifest and generated
name snapshot. The resource has twelve source families and six explicitly
identified resource cultures.

## 7. Dependencies

The importer uses the existing Node.js installation. The app and reporting
tool use the existing Vite, React and Rust dependencies. L3 adds no package,
crate or service dependency.

## 8. Files created

The terminology directory adds the registry, resolver, identity, presentation,
journal and coverage modules, source manifest, generated name resource and
Vitest suite. Rust adds `journal_terminology.rs`, with generated
`JournalGameTerm.ts` and `JournalTermObservation.ts` bindings. The importer
and reporter live in `scripts/import-terminology.mjs` and
`scripts/terminology-report.mjs`. Seven localization documents describe the
architecture, inventory, sources, coverage, glossary, maintenance and results.

## 9. Files modified

Phase L3 updates the catalogue, market normalization, material inventory
filter, Rust module list, locale normalization, desktop command registration
and generated command names. It updates React surfaces listed in section 16,
a Playwright localization spec, npm script registration, licensed attribution,
repository architecture and seven existing localization guides.

## 10. Identifier audit

FDevIDs numeric IDs are the base for ships, equipment, commodities and
materials. Journal symbols and historical catalogue names are aliases. The
audit found shared equipment names and reward symbols, distinct security
entries with the same display label, and the deprecated Bernal station model
alias for Ocellus. Names of players, factions, ship custom names, destinations
and biological identifiers retain their original scope.
[Identifier audit](LOCALIZATION_TERMINOLOGY_INVENTORY.md)

## 11. Categories

Twenty-six categories have reference entries. The resolver also has categories
for journal-only variants and open mission, permit and mining-resource
inventories. Mining commodities and raw materials already represented in
another category count with their primary identity.

## 12. Resolver

The resolver accepts an explicit locale and returns label, original ID,
canonical ID where established, status and resource source where applicable.
An exact known identity takes precedence over an ambiguous alias.

## 13. Normalization

Aliases recognize verified Frontier wrappers, catalogue forms and Codex
symbols. Inputs retain original values. Stellar codes remain case-sensitive.
Search folds Latin accents and case while preserving Cyrillic distinctions.

## 14. Journal-localized values

The bounded desktop command reads an accepted event by source, position and
timestamp. It reads headers once per requested file and associates the nearest
preceding valid header. Unsupported headers, source ambiguity and missing
localization evidence use the fallback. The observation allowlist covers
organic names, jurisdiction, station, ship and material pickup fields. The
active application and speech locale can differ from either journal session.

## 15. Fallback

Eligible same-observation text has first priority. Approved local resource
names follow, then the English reference, an existing reliable fallback if
available, and a readable rendering of the original identifier. Ambiguous
aliases retain candidates. Missing names preserve telemetry processing.

## 16. Runtime integration

| Module | Integrated paths |
| --- | --- |
| Dashboard and commander | Current hull and combat rank, system government, economies, security, allegiance and station classification |
| Trade and engineering | Docked market labels, search and stable rows, material inventory cards, details and search, pickup notice, material trade choices and engineering budgets |
| Mining | Nearby mineral and commodity selectors, ring composition, Tactical HUD scan labels and resource filters, and resource details in webview notices |
| Explorer and navigation | Body list and details, classifications, atmospheres, geological values, terraforming, and route star classes |
| Exobiology | Explorer biology and native webview tracker use exact observation evidence. Webview notice species labels use the reference where available |
| Combat and outfitting | Target history hull, rank and power labels. Outfitting search includes canonical IDs and symbols |

Remaining paths include broader ship and outfitting displays, recipe and
experimental displays, equipment classes, damage descriptors, mining session
and recommendation prose, exploration signal and mission labels, provider
result rows, and native HUD template localization.

## 17. Localized search

Docked market, material inventory, outfitting and Tactical HUD mining paths
can match terminology at their existing filter boundaries. The shared search
indexes include English and the active locale. IDs, numeric and symbolic
aliases, exact matches and prefixes have deterministic ordering. Selection and
saved planner values retain their stable identities.

## 18. Historical compatibility

The resolver reads existing reference IDs and saved record shapes. Older
records lacking locale provenance use the verified reference or the legacy
fallback when only a display label survives. There are no storage or journal
migrations. Browser stock, trading, engineering, ship, route and discovery
regressions passed. The native test read two differently localized sessions
and checked both original synthetic files byte for byte.

## 19. Provenance

The manifest pins EDDI revision `d3b964ea7c8bb959ad6537f55b308f293a326905`
and records the Git blob hash of each of the 72 input resources. English
reference provenance remains attached to every canonical entry.
[Source and redistribution assessment](LOCALIZATION_TERMINOLOGY_SOURCES.md)

## 20. Licensing and redistribution

The packaged attribution identifies the EDDI development team and Apache 2.0
license and describes the names FrameShift reshaped. FrameShift reused the
existing EDCD, fitting and provider notices for its reference data. Upstream
sources outside the reviewed import remain reference material.
[Pinned EDDI license](https://github.com/EDCD/EDDI/blob/d3b964ea7c8bb959ad6537f55b308f293a326905/LicenseFile.txt)

## 21. Language coverage

| Locale | Required names | Verified | Unverified | Missing | Verified coverage |
| --- | ---: | ---: | ---: | ---: | ---: |
| en-GB | 2424 | 2424 | 0 | 0 | 100.00% |
| de-DE | 2424 | 615 | 49 | 1760 | 25.37% |
| fr-FR | 2424 | 572 | 56 | 1796 | 23.60% |
| es-ES | 2424 | 624 | 3 | 1797 | 25.74% |
| ru-RU | 2424 | 629 | 1 | 1794 | 25.95% |
| pt-BR | 2424 | 650 | 13 | 1761 | 26.82% |

Each canonical entry counts once per locale. Verified coverage is verified
names divided by 2,424. English fallback earns no non-English coverage.
Private journal labels are local observations outside the bundled totals.

## 22. Category coverage

| Category | Canonical entities | Verified English | Integrated | Deferred | Missing English |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ships and manufacturers | 55 | 55 | 49 | 6 | 0 |
| Modules | 1,243 | 1,243 | 1,243 | 0 | 0 |
| Commodities | 412 | 412 | 412 | 0 | 0 |
| Mining modes and ring types | 10 | 10 | 4 | 6 | 0 |
| Engineering | 347 | 347 | 137 | 210 | 0 |
| Exploration | 90 | 90 | 85 | 5 | 0 |
| Exobiology | 166 | 166 | 166 | 0 | 0 |
| Combat | 19 | 19 | 14 | 5 | 0 |
| Trade and navigation classifications | 82 | 82 | 82 | 0 | 0 |
| **Total** | **2,424** | **2,424** | **2,192** | **232** | **0** |

Integrated counts entries whose category has an active display or search
path. Module integration counts canonical outfitting search. The totals
measure implementation reach and do not imply that every entity has a
localized label or appears in every target module. Open categories and their
zero denominators are documented in the
[category and locale matrix](LOCALIZATION_TERMINOLOGY_COVERAGE.md).

## 23. Verification breakdown

The shipped dictionary contains 2,424 English reference labels, 3,090
community-verified translations, and 122 source entries awaiting confirmation
because their wording equals English. The English-identical entries can
appear in coverage and glossary exports with their review status.

## 24. Ambiguous and unknown IDs

The English search index contains 149 ambiguous forms, including 122 module
forms. Ambiguity counts for other locale indexes are between 152 and 155.
An ambiguous name can return several IDs. An unknown ID retains its raw value
and can use matching journal evidence. Development failure messages omit
journal terms and Commander identifiers.

## 25. Supertonic

Supertonic remains the sole production speech engine. The terminology API has
an independent speech locale argument and tests a distinct app and speech
locale in the same scenario. English speech regression tests passed as part
of the suite. Audible playback and native multilingual pronunciation remain
manual or later-phase checks.

## 26. Terminology validation

The deterministic importer matched the pinned inputs byte for byte. The
validator accepted all shipped IDs, aliases, metadata, sources and names.
The report and glossary exporter ran successfully. The schema checks include
empty names, unsupported locale keys, Unicode and canonical collisions.

## 27. Frontend tests

TypeScript and ESLint passed. Vitest passed **4,518 tests** in 123 files. The
new resolver tests cover scoped IDs, fallback, ambiguity, accents, Cyrillic,
journal provenance, historical name retention and independent speech locale.

## 28. Rust tests

The Windows all-features harness passed **435 tests** with 13 existing
ignored tests. The new journal evidence tests check mismatched timestamps and
files, invalid or later headers, legacy sessions and Portuguese scope.
The generated IPC types and command name list were refreshed.

## 29. Integration and regression tests

Playwright passed **274 tests**. The new localization flow changed the app
language across windows, confirmed French and English material search and
kept the same stock selection and trade calculation. The native Elite Intel
fixture passed its socket, page and tab, replay, overlay close and persisted
preferences checks.

## 30. Windows validation

The x64 MSVC Preview executable ran in WebView2 with isolated synthetic
journal data. Two observations of the same Codex identifier rendered their
matching French and German variant labels. When the locale differed, the
overlay used the English species reference. The speech setting stayed
English and journal bytes matched the original fixtures.

## 31. Linux validation

Linux-native build, installation and live WebKitGTK acceptance remain open.
This Windows host has no installed WSL distribution or Linux container
runner. The Windows browser suite exercised the simulated Linux voice
settings branch, and the Rust tests cover portable locale logic.

## 32. Build and packaging

The combined Preview produced the Windows x64 NSIS installer and executable
at version `2.0.0-rc.1`. The installer is 69,170,015 bytes and has SHA-256
`0e917c0b6f23374415d0a92f0e44a813b51b0ac95f4543a2313b3dd2de59e6b2`.
The packaged executable ran through both native tests. Installer execution
and upgrade or uninstall acceptance remain manual checks.

## 33. Performance

Seven interleaved local Windows Edge samples compared the built L2 and L3
Preview resources on a Ryzen 7 7700X. Median main readiness was 230.2 ms in
L2 and 231.8 ms in L3. Surface Tracker readiness was 176.2 ms and 181.7 ms.
Sampled JavaScript heap was 15,730,648 bytes and 17,370,451 bytes. The entry
JS grew by 156,804 bytes raw and 44,170 bytes gzip. Offline locale switching
took 12.5 ms in the main window and 14.0 ms in the overlay at the median,
with zero network requests across all seven switches.

The Node/Vite microbenchmark measured 5.51 ms for initial module search
including index construction, 0.000239 ms per warmed lookup, 0.119 ms per
warmed module search and 0.029 ms per warmed commodity search. Each median
used seven batches of 100,000 lookups or 200 searches. Timings are local
measurements and include neither cold native process startup nor disk I/O.

## 34. Outstanding conflicts

The validated resource supplies one chosen candidate per category, ID and
locale. No disallowed canonical or single-slot source conflicts were found.
Same-name equipment and classification candidates remain ambiguous by design.
Verify community spelling and contextual differences against current in-game
observations during native-speaker review.

## 35. Translation gaps

Ship, manufacturer, equipment variant, engineer, blueprint, experimental,
species and many geological forms use English references. Unreviewed
English-identical resource entries, six unnamed reference genera, and
complete variant, mission and permit inventories remain open. The coverage
matrix exposes the gaps by language and category.

## 36. Known limitations

Companion-file values and flattened HUD data lack reliable per-field
provenance for this resolver. Some historical records carry a legacy
label only. The bounded evidence query covers up to 64 visible observations.
Application copy, native notices, Tactical HUD templates and multilingual
speech follow their own phase gates. Two chunks still trigger the existing
Vite size warning.

## 37. Manual acceptance

Open checks include native-speaker comparisons against the current game,
installation, upgrade and removal in disposable Windows and Linux profiles,
live Windows and Linux journals, real Elite Intel companion interoperability
and audibly verified English Supertonic output. Confirm pronunciation and
terminology inflection in the later speech work.

## 38. Documentation

The localization directory contains the L3 architecture, canonical inventory,
source and license assessment, coverage, glossary, importer maintenance and
this execution report. The shared architecture, terminology plan, developer
guide, translator guidelines, speech architecture, test plan and roadmap
include L3 guidance.

## 39. Phase L4 readiness

The report, glossary and offline terminology APIs are ready for Phase L4
review and translation authoring. Source gaps, unverified names and the
remaining platform acceptance are explicit. Phase L4 application language
pack work has not started.
