# Exobiology prediction consistency — Preview 10

The simple Explorer Overview remains the main view. Exobiology Findings groups alternatives under each body and its observed biological signal count. FSS, DSS and Identified badges explain how far the local survey has progressed. Missing counts remain unknown, and environmental suitability alone does not add a body to Findings.

## Conditions and evidence

The shared rule table expands from 21 to **89 species across 15 genera**, using 100 independently transcribed occurrence rules from [DSN's published species conditions](https://ed-dsn.net/en/conditions-of-emergence-of-exobiological-species-on-planets-a-atmosphere-fine/). Reproduce the table with `node scripts/update-exobiology-rules.mjs`. Existing species identifiers, names and base prices come from the bundled reference catalogue. The TypeScript and Rust engines consume the same table and synthetic prediction cases.

Rules support recorded atmosphere, planet class, gravity, temperature, arrival distance, volcanism and explicit parent-star context. Required missing inputs cannot satisfy a condition. An unrelated A star elsewhere in a system cannot satisfy a governing-star rule. DSS genus observations exclude other genera; identified personal species occupy recorded signal slots. Community sightings remain separately labelled, and a contrary community genus cannot override local DSS evidence.

This is an independent factual implementation. No OD Explorer code, prediction library or assets are copied. Its public UI behavior informed the survey stages and range presentation; the exact shared ODUtils prediction engine was not available for a source-level parity audit.

## Possible body base range

The displayed body range combines identified species with the supported alternatives that can occupy the remaining biological signals. Alternatives within one genus do not add together. At FSS, different candidate genera may be alternatives for the same signal. DSS narrows those choices.

For the synthetic regression corresponding to the reported high-gravity CO2 HMC example:

- FSS: one biological signal, Bacterium Aurasus or Stratum Tectonicas; **1–19.01 M Cr** supported body base range.
- DSS with Bacterium genus: one remaining possibility, Bacterium Aurasus; **1 M Cr**.
- Species identification: the journal species is shown as confirmed; a partial sample still adds no collected credits.

An asterisk means an incomplete subtotal or genus reference range. An unsupported payout stays unknown. These are possible base values, not guaranteed body totals or collected earnings. The existing collected Exobiology base / conditional first-logged bonus strip, sale cutoffs and Cartographics estimate remain separate.

## Limits

- Regional exclusions and colour variants are not inferred; matching environments can retain extra possibilities compared with OD Explorer.
- Nebula-distance-dependent Electricae Radialem is unsupported. Electricae Pluma covers only a verified governing A star with recorded V/Va/Vb/Vab/Vz luminosity; other luminosities stay unsupported.
- Ambiguous temperature endpoints use open bounds. No undocumented pressure thresholds, probabilities or first-footfall entitlement are invented.
- Unknown signal slots, unsupported species and multiple organisms from one genus can leave the displayed range incomplete. The range describes supported candidates, not exhaustive guaranteed bounds on every possible sale.
- Community data is optional, separately consented and subject to provider coverage and age. No new service is contacted by this rule update.

## Channel and verification

This is the combined **0.10.2-preview.10** build on `preview`, preserving Explorer, Exobiology, Powerplay and the revisioned live-state / renderer-recovery changes. It keeps the existing `com.frameshift.command.preview` identity and data directories. Install it over the existing Preview; it does not update the stable application. Journals remain read-only. Master and the public production updater feed are unchanged.

See the accompanying build and native acceptance receipts for completed checks and synthetic screenshots. Native tests use isolated synthetic journals and databases; foreground gameplay remains a user acceptance check.
