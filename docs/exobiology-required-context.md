> Promoted to stable v0.10.7 with user release authorisation. See [stable acceptance](RELEASE-0.10.7.md). The Preview evidence below describes the original test build.

# Exobiology required-condition audit — Preview 0.10.7.1

## What changed

Automatic species predictions now require every applicable environmental input to be known and within the existing audited limits. This applies to both TypeScript Findings and Rust notification candidates. Missing conditions previously produced a named tentative possibility; they now withhold that species until the missing data arrives. The normal journal revision recalculates predictions immediately. No new requests, polling, provider consent or journal writes are introduced.

The audit covers all 91 Odyssey species in the condition table: 89 have recorded positive comparison cases; Stratum Limaxus and Radicoida Unica remain disabled for automatic inference under the documented API anomalies. The [per-species inventory](exobiology-required-context-audit.csv) lists the applicable condition groups and special restrictions. The 60 legacy Codex entries still have observation display only, without invented occurrence predictions.

| Condition | Examples / scope | Behaviour |
| --- | --- | --- |
| Nebula proximity | Electricae Radialem | Requires a finite, nonnegative recorded distance of 500 LY or less. Unknown distance is withheld. |
| Arrival-star distance | Clypeus Speculumi | Requires the recorded distance to meet the 2,500 Ls minimum. |
| Special system stars | Electricae Pluma, Stratum Araneamus | Requires an eligible recorded system star. |
| Governing-star variants | Species with star-dependent eligible variants | Missing star context no longer admits an automatic species name. Existing audited parent traversal is retained. |
| Galactic region | Regional Aleoida, Cactoida, Frutexa, Fungoida, Osseus, Stratum, Tubus and Tussock species | Requires usable coordinates in an allowed raster region. |
| Atmospheric composition | Clypeus, Concha, Fonticulua, selected Fungoida and Recepta species | Required composition thresholds must be measured; the ten historic missing-composition exceptions are now withheld. |
| Surface materials | Material-dependent Bacterium, Electricae, Concha, Fumerola, Fungoida, Osseus and Recepta variants | Requires an eligible material with a finite abundance greater than zero and no greater than 100 percent. |
| Volcanism | Volcanic Bacterium, Fumerola and Osseus rules | Required volcanic data must be recorded and compatible. |
| Numeric limits | Applicable gravity, pressure and temperature branches | Missing, negative, nonfinite or incompatible measurements cannot satisfy a requirement. |

The shared table contains an explicit `predictionPolicy`. The sole allowed advisory is the already audited Cornibus case outside its published temperature band: the installed comparison API admits those known-input cases. It remains labelled Tentative and requires all other environmental context. This is not an allowance for missing data or a personal species confirmation.

## Observation evidence remains independent

Personal ScanOrganic identifications remain authoritative even if environmental inputs are missing or contradictory. DSS still displays the observed genus as “species unknown” when inference is withheld. Sourced Canonn sightings remain separately labelled community reports. None of these is converted into an unsupported automatic prediction. Collected credits are unchanged.

## Sources and limits

The existing [OD condition audit](exobiology-od-audit.md) and immutable [recorded API comparison](../fixtures/exobiology-od-comparison.json) remain the factual baseline. The [OD Explorer caller](https://github.com/WarmedxMints/OD-Explorer/blob/main/ODExplorer/Stores/ExplorationDataStore.cs#L673) calculates nearest-nebula distance before prediction; FrameShift has no such catalogue yet. This change therefore withholds automatic Radialem while distance is unknown, rather than claiming it is absent or fabricating a distance. Verified nearby-distance inputs are covered by synthetic tests, not a new live catalogue integration.

No environmental model guarantees that an organism occupies a signal. Regional raster cells remain approximate, colour rendering remains outside this change, and observations can supply better evidence than a model. This audit tightens missing-input handling; it does not claim a new exhaustive discovery of every hidden game condition.

## Verification

The shared [required-input fixture](../fixtures/exobiology-required-context.json) contains 130 positive species/atmosphere baselines spanning all 89 eligible species. Both engines remove required measurements, coordinates and star records to check that those incomplete species are withheld. Both also retain the original 9,908-case comparison; its ten old missing-composition allowances now correctly return no automatic candidate. Additional checks cover the 500 LY boundary, invalid material abundance, independent observations and notification eligibility.

See [validation receipt](exobiology-required-context-verification.json) for the final checks and combined Preview artifact. Stable Master and the public updater remain v0.10.6.

The verified story is journal-derived body/context → species requirements → Findings and notification candidates. TypeScript validation, 653 frontend tests, 92 Rust tests (one intentional ignore) and 15 browser tests passed. Browser fixture transitions verify unknown/near/far nebula gating and preservation of observed genera. Rust tests verify notification eligibility and personal identifications. The combined Windows Preview installer built successfully. The packaged WebDriver smoke test stalled before its isolated test window opened, so native runtime acceptance is incomplete; the installed production app was not replaced. The Preview has not been installed or publicly released.
