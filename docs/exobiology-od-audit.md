> Promoted to stable v0.10.5 with user release authorisation. See [stable release acceptance](RELEASE-0.10.5.md). The Preview evidence below records the original audit.

# All-species OD Explorer condition audit

The user requested an audit of OD Explorer's conditions across all FrameShift species. The installed OD Explorer 2.0.15 prediction assembly was inspected on a temporary extracted copy, and its public prediction API was queried with synthetic inputs. OD Explorer, its database and game journals were not changed. No OD binary, implementation code or assets are bundled with FrameShift.

Comparison assembly SHA-256: `CDA999882448ADC2D1AC676060FA7AF0989E211A4BD94D644BE0783451DF36AC`.

## Result

The older DSN summary gate is replaced by one independently represented factual condition table covering all 91 Odyssey species exposed by the installed OD API. Both TypeScript display predictions and Rust notification predictions evaluate the same table. The audit includes permitted bodies/atmospheres, per-atmosphere temperature and pressure ranges, gravity, composition, volcanism, region and eligible star/material variants. It corrects the broader HMC Tussock omission, additional atmosphere combinations, rounded gravity limits, inclusive/exclusive boundaries and special conditions that are not exposed by a species' headline numeric properties.

The shared corpus contains 9,908 unique synthetic cases from 10,609 API calls, spanning all 91 audited Odyssey species; 89 species have positive API results. Fully specified cases match the recorded OD API eligibility. Ten missing-composition cases deliberately retain a labelled tentative candidate where OD returns no result; they never establish a supported species or add collected credits. These exceptions are explicit in the fixture and tested in both engines. The corpus is bounded coverage, not a claim of exhaustive agreement on every possible input.

The [per-species audit](exobiology-condition-audit.csv) records counts and table coverage. The source table and test corpus contain no personal journal records, Commander identity or runtime dependency on OD Explorer. The temporary extraction/probe tools remain ignored under `.tools/`.

## Important distinctions and limits

- `Species inferred` continues to mean one supported candidate for a DSS-observed genus. A personal biological observation establishes `Identified`. Unknown context remains explicit; no fictional probabilities or first-footfall claims are added.
- Limaxus' installed API checks an empty temperature interval and yielded no positive result. Automatic inference is withheld, while personal identifications remain authoritative.
- Radicoida's installed API yielded no positive result in the audited location/environment probes despite its declared properties. Its automatic prediction is withheld rather than presenting an unverified match. The catalogue and personal identification remain available. This is a documented coverage limit, not proof that the organism cannot occur.
- Cornibus' API admits cases outside its published temperature range. Those remain explicitly tentative in FrameShift when the other context is complete.
- Radialem now has a nebula-distance condition (within 500 LY). Missing nebula distance remains uncertain. This task does not introduce an external nebula catalogue or invent a distance.
- The regional raster remains approximate near boundaries. Existing governing-star traversal is retained. The audit checks species eligibility, not complete colour-variant presentation or every multi-star combination.
- Numeric unit conversion is rounded at 12 decimal places solely to remove multiplication/division noise at exact bounds; the physical condition limits are not widened.

## Validation and delivery

TypeScript validation, 519 frontend tests, 94 Rust tests (two intentional ignores), and 18 focused Explorer browser checks passed. Both engines test the same API corpus. Native packaged acceptance and installer details are recorded in [verification receipt](exobiology-od-audit-verification.json).

The combined Preview is `0.10.5-preview.2`, built with the canonical Preview builder and existing `com.frameshift.command.preview` identity. Stable Master/public remains v0.10.4. Close Preview before installing the new Preview installer. Journals remain read-only; existing production data and update installation remain isolated.

## Sources

The primary comparison is the user's installed OD Explorer public prediction API, pinned by assembly hash. [OD Explorer's caller](https://github.com/WarmedxMints/OD-Explorer/blob/main/ODExplorer/Stores/ExplorationDataStore.cs) documents its journal inputs. Prior independent research references remain in [context provenance](exobiology-context.md), including Canonn and the licensed regional map. The older [DSN summary](https://ed-dsn.net/en/conditions-of-emergence-of-exobiological-species-on-planets-a-atmosphere-fine/) remains a historical source; it is no longer an exclusion gate before the audited conditions.

The wider FrameShift reference catalogue also contains 60 legacy surface/space Codex entries. OD's Odyssey species API does not expose occurrence predictions for those; their observation display is preserved.