> Historical Preview 11 report. The current matching model and acceptance are documented in [the all-species audit](exobiology-od-audit.md).

# Exobiology context filtering — Preview 11

The simple Overview, grouped biological signals and collected-value strip remain. Both prediction engines now apply the same species-context table in addition to the existing occurrence rules. The context table covers 89 supported species: geographic regions, species-specific pressure/gravity limits, available star/material-dependent variants, and the verified composition/no-volcanism conditions for selected species.

## Evidence and comparison

The contextual restrictions are independently represented factual data, checked against Canonn research pages and the public numeric, region and variant properties of the user's installed OD Explorer prediction library. The comparison assembly's SHA-256 is retained in `data/exobiology-context.json` for provenance. Public API input/output probes were run on a temporary extracted copy, without changing OD Explorer or its database. No OD executable, library, implementation source or assets are shipped or required at runtime.

Primary research references:

- [Canonn Frutexa](https://canonn.science/codex/frutexa/)
- [Canonn Tussock](https://canonn.science/codex/tussock/)
- [Canonn Stratum](https://canonn.science/codex/stratum/)
- [Canonn Osseus](https://canonn.science/codex/osseus/)
- [Canonn Concha](https://canonn.science/codex/concha/)
- [OD Explorer's prediction inputs](https://github.com/WarmedxMints/OD-Explorer/blob/main/ODExplorer/Stores/ExplorationDataStore.cs)

The offline Galactic-region raster is from Ben Peddell's [EliteDangerousRegionMap](https://github.com/klightspeed/EliteDangerousRegionMap), pinned to `6c1191a58e1e593966f44f16235ab39d1ad24d84`. Its MIT notice is bundled with both build channels. The raster cells are approximately 50 LY wide; boundaries are approximate. No additional network provider or consent is introduced.

## Reported six-versus-eleven regression

The reported rocky CO2 moon has three recorded signals, 178.764923 K, 1.788134 m/s² gravity and 6289.107422 Pa pressure. Recorded system coordinates place it in Elysian Shore. Composition is 99.009911% CO2 and 0.990099% SO2. Same-system F/K stars provide possible eligible variants. These conditions are represented anonymously in a synthetic regression; personal journal records, Commander identity and paths are not included.

The corrected result is six alternatives for three signals: Aleoida Arcus, Bacterium Aurasus, Concha Labiata, Osseus Cornibus, Stratum Paleas and Tussock Albata. Frutexa Acus/Fera, Tussock Propagito/Pennatis and Stratum Excutitus/Limaxus are excluded by incompatible regional conditions. A three-genus DSS observation narrows the same body to three candidates without adding collected credits.

There is an explicit Cornibus compatibility exception. Its declared/published temperature band starts at 180 K, but OD Explorer's actual prediction API retains it below that band when other context permits it. FrameShift retains an **explicitly tentative** possibility outside the band only when the remaining required context is verified. The original temperature band is preserved; no arbitrary new lower threshold or tolerance is asserted. Missing region, composition, pressure or parent-star context cannot activate this exception. The candidate evidence records the reason and the body value range is starred. This is a possibility, not a confirmed organism.

## Unknown context and authoritative observations

Known incompatible inputs exclude a prediction. Missing context retains ordinary eligible candidates only as tentative/incomplete, with the missing fields in their evidence. Empty volcanic strings explicitly mean no volcanism; absent fields remain unknown. Pressure converts journal Pa to atm using 101325 Pa/atm; gravity converts m/s² to G using 9.80665. Sulfur/Sulphur spelling and white-dwarf/Wolf-Rayet subtype aliases are normalized.

Parent-star traversal follows the selected system's body graph. An explicitly declared but unavailable star cannot be replaced with an unrelated star. Binary barycentres without an identified governing star may fall back to recorded stars from that same system, matching OD's documented caller behavior. Possible variant eligibility does not identify a colour. Missing material observations remain uncertain.

Journal-identified species are retained regardless of model disagreement. DSS genus lists narrow predictions; alternatives remain grouped under the real signal count. Candidate prices and incomplete body ranges never increase collected credits. The existing collected base / conditional first-logged bonus totals, sale cutoffs, replay isolation and incremental live-state transport are preserved.

## Remaining limits

This update reproduces the reported comparison and adds broad contextual exclusions; exhaustive parity with all OD custom species overrides is not claimed. The existing DSN occurrence subset remains the base model. Nebula-distance-dependent Radialem, unrepresented atmosphere combinations and complete colour-variant prediction remain unsupported. Raster boundary cases and incomplete scans can produce differences. Tentative data remains labelled; no fictional probabilities or first-footfall claims are introduced.

Install the combined `0.10.2-preview.11` over the existing Preview after closing it. It keeps `com.frameshift.command.preview`, existing Preview data and all combined features. The installer is local and unsigned; it is not installed automatically. Stable Master, public distribution and the production updater feed remain unchanged. Return to stable by closing Preview and launching the production shortcut; no stable-data rollback is needed.
