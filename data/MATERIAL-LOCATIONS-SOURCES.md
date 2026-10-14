# Material reference provenance

Reference version: `2026-10-14.1`. Editorial review: 14 October 2026. Review dates are not observations of the game.

## Catalogue and layout

The feature reuses the project's existing `material.csv` (EDCD/FDevIDs) and generated `catalog.json`, without replacing journal identifiers or inventing new grades. Families come from the catalogue, including the seven numbered raw families. Default family ordering follows the community Material Trader charts; grades ascend within each row. Standard capacities apply per material. Non-tradable special families retain their catalogue grades but show an unknown capacity rather than applying an unverified standard limit.

- [EDCD FDevIDs](https://github.com/EDCD/FDevIDs), existing bundled identifiers/grades/families; no new bulk import.
- [Community trader chart](https://scotty.newlevels.org/mantrade/) and [encoded trader chart](https://scotty.newlevels.org/enctrade/), used to cross-check ordering; no website text, images or code copied.
- Existing Coriolis attribution/licence remains in `CORIOLIS-LICENSE.md`.

## Farming locations

- [Live terrain report, 21 January 2023](https://www.reddit.com/r/EliteDangerous/comments/10huxqq/): Polonium, HIP 36601 C 1 A, -57.4599 / 126.9543.
- [Community report, 18 December 2022](https://www.reddit.com/r/EliteDangerous/comments/zp36kd/): alternative Polonium area; Ruthenium, Tellurium, Technetium, Yttrium, Antimony and Selenium locations. These are historical community reports and are automatically marked **Outdated / Needs Verification** after two years. They are not Legacy numbered biological POIs.
- [NEWP engineering guide](https://newp.io/engineeringguide): Jameson's Crash Site, HIP 12099 1 B, -54.3803 / -50.3575; encoded-data acquisition, crystal-shard body associations and HGE acquisition conditions. The fixed site's publication/observation date is unknown. Current game markers and terrain should be checked.
- [Engineering Materials reference](https://elitecheatsheet.com/engineering-materials): mission-reward acquisition for Biotech Conductors and Exquisite Focus Crystals, rather than treating either as a guaranteed HGE drop.
- HGE condition records reuse the existing `hge-rules.json` and its existing NEWP provenance. They have no fixed planetary coordinates or fabricated system names.

Sources were researched as public references, rather than scraped into a third-party database. Only a small independently curated set of game facts is included, with original descriptions authored for this project and links to the reports. No source prose, imagery or entire third-party dataset is redistributed. No broad reuse licence is asserted for those websites. Datasets without clear bulk-reuse permission were not imported. Personal entries are user-provided, explicitly marked and stored separately from this reference.

## Stellar coordinates

Four fixed systems were queried directly from the [EDSM public system API](https://www.edsm.net/en/api-v1) on 14 October 2026. Their exact API reference URLs and coordinates are stored in `material-locations.json`. These are stellar Cartesian coordinates in light years. They are never used as planetary surface coordinates or as an invented planet radius. No Commander information was submitted for these reference lookups.

## Telemetry and native window

- [Frontier Player Journal manual, section 14](https://hosting.zaonce.net/community/journal/v32/Journal_Manual-v32.pdf): replaced Status.json file, planetary coordinates, radius, heading, altitude and HasLatLong/Flags2 context. The document is dated; the implementation accepts extensible fields and uses only those observed values it can validate.
- [Tauri WebviewWindowBuilder](https://docs.rs/tauri/latest/tauri/webview/struct.WebviewWindowBuilder.html): window creation must run in an asynchronous command on Windows. Window geometry uses physical monitor work areas, with a safe fallback when a saved monitor is absent.

Coverage is intentionally limited to attributable sources. A material without a supported site receives an explicit empty state and acquisition guidance; the app does not invent one. Different sites on a body describe survey areas, not a guarantee that a deposit is present at a coordinate.
