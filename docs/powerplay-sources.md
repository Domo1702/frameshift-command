# Powerplay audit — 23 October 2026

> Historical local-provider baseline for stable 0.10.0. Private 0.10.1 Preview 1 adds separately consented EliteHub Vault GraphQL through the Intelligence view; see [current provider verification](powerplay-intelligence-0.10.1-preview.md). The local scenarios below remain local and are not promoted to community-confirmed forecasts.

## Approved baseline and scope

Remote production `master` was verified as `a25a0bb9673ea6901f874b3002d8c4d2417b1ba7`; the v0.9.1 release tag resolves to `1dcb4715ea37db3a7c7e7ea25f7c4e4d7e4f1d05`. The new branch is `codex/powerplay-operations-preview`, based on that approved production baseline. Explorer work, including `codex/exploration-game-overlays` at `3d088c5`, remains separate. No Explorer code is imported, no public release is published, and production master/update feeds are unchanged.

## Sources, permissions and implementation decisions

| Source | Use | Permission / limits |
| --- | --- | --- |
| [Frontier journal manual v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf) | Legacy Powerplay, collection/delivery, join/leave/defect and location schema baseline | Public developer documentation. Predates Powerplay 2.0; not used as sole authority for new events. No prose or sample Commander data redistributed. |
| [EDCD/EDDI events](https://github.com/EDCD/EDDI/tree/d3b964ea7c8bb959ad6537f55b308f293a326905/Events) and [EventParsing](https://github.com/EDCD/EDDI/blob/d3b964ea7c8bb959ad6537f55b308f293a326905/Events/EventParsing.cs) | Primary parser/event definitions for `PowerplayMerits`, `PowerplayRank`, current system progress/counters | Apache-2.0 upstream; implementation here is original and imports no upstream code. Only factual schema names/semantics are used. `TotalMerits` is the accumulated balance; `MeritsGained` is retained separately. |
| [EDPowerPlay public guide](https://edpowerplay.com/guide) | Publicly described 20/30 LY support rules and weekly Thursday 07:00 UTC schedule | Read as game-mechanics documentation only. No documented integration API, data licence, redistribution agreement or request contract was established. No backend endpoints, datasets, source code, algorithms, logos or portraits are copied. No EDPowerPlay data adapter is enabled. |
| [Original player-observed progression guide](https://inara.cz/elite/logbook/84502/) | Factual PP2 cumulative merit thresholds, cross-checked against current public guides | Player-authored observations, not a server API or guarantee. A small independently encoded numeric reference model is labelled as a reference. Journal rank remains authoritative; starter requirements are not inferred as complete. No prose, imagery or galaxy records copied. |
| [NEWP module guide](https://newp.io/ppmodules) | Limited signature-module/rank-34 factual reference, cross-checked against the progression guide | Only a small factual list is encoded. The page includes a staff review note; in-game reward/stock checks remain necessary. Complete perk/care-package lists and later unlock order are deliberately not claimed. No imagery, descriptions or code copied. |
| [EDDN project documentation](https://github.com/EDCD/EDDN/blob/live/README.md) | Coverage and integration audit | A stream, not a complete searchable archive. No receiver, uploader or implicit consent is introduced. Future integration must audit the live schemas, downstream licence and operating requirements. |
| Existing FrameShift System Search / Spansh / EDSM | Contextual handoffs | Existing consent, caching and rate limits are preserved. This module does not claim those services supply PP2 state/control points without a verified adapter contract. |

## Evidence and numeric interpretation

- `Powerplay.Merits` establishes a balance baseline. `PowerplayMerits.TotalMerits` replaces that baseline; successive supported totals establish an observed change. Missing baseline means unknown change. Repeated totals produce zero rather than another reward. Negative corrections are retained. Snapshot differences are not attributed as new awards.
- Collect/deliver quantities never imply merits. A merit event without its own system/activity attribution is labelled Unattributed, with the current location preserved only as context.
- Join/leave/defect reset incompatible personal progression. Foreign-power merit/rank updates cannot silently repledge a known profile. Current-system controllers are independent of personal pledge.
- Location/FSDJump/CarrierJump records preserve only fields present in that observation. Missing controller/state/progress does not inherit older territory facts. `Powers` is not treated as the controlling power.
- `PowerplayStateControlProgress` and conflict fractions are displayed as their observed fraction × 100, not galactic influence or guaranteed next state. Missing, invalid or apparent overflow values remain unknown. No upstream overflow-repair algorithm is copied.
- Control-point reinforcement and undermining counters are separate from Commander merits and from cumulative territorial control points. No conversion from one into another is invented.
- Historical/Legacy state names are not silently translated into PP2 Fortified/Stronghold states. Hudson history is not renamed to Archer. Existing Commander allegiance identification is preserved, including Yuri Grom's existing Independent affiliation where a conflicting third-party table was found.

## Strategic model boundary

`pp2-local-2026-10-23` independently links observed same-power Exploited systems to Fortified anchors within 20 LY, or Stronghold/Headquarters anchors within 30 LY, using Euclidean 3D system coordinates. Only current-cycle, valid-coordinate observations qualify. Display layout is schematic; it is not evidence of distance. A bounded regional graph shows a subset of the available records.

Loss/downgrade scenarios remove or shorten a selected anchor's support radius and recompute remaining *observed* alternatives. No recursive territorial-collapse algorithm is imported. Results are potential loss of known support, never “will fall,” a future influence percentage, or a success probability. Headquarters are excluded as removable anchors. Personal travel history cannot establish complete regional coverage; all scenarios retain an insufficient-coverage qualification. Tick timing is a reference schedule, not a fabricated cycle number or a live server-maintenance guarantee. Weekly boundaries flag territorial evidence as old without resetting personal merits.

## Available versus unavailable

Available: personal pledge/rank/merit tracking, indexed local history, local system search and evidence, saved targets/notes, defensible local candidates, observed support graphs and hypothetical anchor-loss/downgrade investigations, module-reference handoffs and existing System Search/Mining/Commodities navigation.

Unavailable: an authorised, exhaustive galaxy-wide Powerplay index; external CP trends; complete current rewards/perks; server weekly-assignment inventory; authoritative current cycle identifier; and a complete cascade forecast. The provider contract reports these capabilities as unavailable rather than manufacturing records or probabilities. A future provider needs explicit API/schema, data-use/redistribution terms, bounded geographic query support, original observation timestamps, request limits, consent and offline/cache behavior.

## Privacy and artwork

Powerplay operates offline from the existing journal reader. New storage is local and Commander/profile scoped. It never modifies game files, uploads Commander history, simulates keystrokes or automates game actions. Existing bundled FrameShift space/station artwork is thematic decoration. The original 23 October baseline used no leader portraits or Power logos. Downloaded audit application source files remain ignored developer material and are not bundled.

## Pledged-power portraits — 27 October 2026

The user requested a matching image for every user's pledge. The My Power panel now selects a bundled portrait from the selected Commander's recorded Power, independently of the current system controller or search filters. It reacts to pledge/Commander changes and uses a neutral flag for unpledged, unknown or failed images. Twelve current leaders are covered; Zachary Hudson has a separate historical/Legacy portrait and is never renamed to Jerome Archer.

Portrait assets were taken from the displayed background images on the public [Inara powers directory](https://inara.cz/elite/powers/) and the historical [Hudson profile](https://inara.cz/elite/power/6/). Source URLs, retrieval date, sizes and SHA-256 hashes are in `data/powerplay-media.json`; ownership attribution is retained in [portrait notices](../public/powers/NOTICES.md). These game/character images are not claimed as MIT-licensed. No EDPowerPlay application imagery or source was copied. All portrait bytes are local at runtime, with no account or external image request.
