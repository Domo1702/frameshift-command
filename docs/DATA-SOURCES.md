# Data provenance and attribution

## Journals

The [Frontier journal manual v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf) is the versioned parser baseline. Unknown fields/events are retained. Observations carry original timestamps/source paths; historical imports are cached. Authoritative snapshots replace previous deltas. Companion files are reconciled conservatively without inventing commander ownership.

## Bundled catalog

The commodity catalogue also includes 142 rare-good identities from [EDCD/FDevIDs rare_commodity.csv](https://github.com/EDCD/FDevIDs/blob/master/rare_commodity.csv), retrieved 2026-10-29. The source snapshot is retained in `data/rare_commodity.csv`; `data/rare-commodities-source.json` records its hash. English names, IDs, categories and historic origin market IDs are factual reference data; this does not establish live stock, price, legality or allocation.

`data/catalog.json` was compiled on 2026-10-11 from [EDCD/coriolis-data](https://github.com/EDCD/coriolis-data), revision `0db9234b5b9ce8c939ea84133d7ce336eea88e27`: 47 hulls, 970 module records and engineering recipes. The 137 material identifiers/grades/categories come from [EDCD/FDevIDs](https://github.com/EDCD/FDevIDs), retained as `data/material.csv`. Snapshot counts do not establish calculation parity for all records.

The original [license](../data/CORIOLIS-LICENSE.md) is retained. Game data belongs to Frontier and is subject to Frontier's terms; Coriolis-specific code is MIT. The data is not represented as MIT-licensed. This personal local build has not undergone a separate commercial distribution rights review.

Display-name tables in `data/outfitting.csv` and `data/shipyard.csv` are from [EDCD/FDevIDs](https://github.com/EDCD/FDevIDs), retrieved 2026-10-11. `data/name-sources.json` records source URLs, row counts and SHA-256 content hashes. These cover journal aliases and armour localization tokens that are absent from the bounded fitting catalog. Readable localized game names are preferred; unknown identifiers receive a readable fallback. These tables add naming coverage without claiming additional fitting/calculation support.

To reproduce, check out the pinned source under `.tools/coriolis-data` and run `node scripts/compile-catalog.mjs` with the checked-in material CSV. Updates must retain attribution/version metadata and rerun tests. Module IDs include category/group/upstream ID/symbol because upstream short IDs and pre-engineered symbols overlap.

The jump formula was checked against [Coriolis calculations](https://github.com/EDCD/coriolis/blob/master/src/app/shipyard/Calculations.js) and numeric fixtures. Only documented supported engineering factors are modeled; experimental/combat effects are not inferred.

## External/AI

EDSM retains source endpoint/system identifier, retrieval/expiry timestamps and classification. Retrieval time is not observation time. Community results cannot replace authoritative inventory. EDSM docs retrieval returned 403; a live public system endpoint was probed and response shapes are validated.

Spansh public systems/stations/bodies searches were checked against its own published client request construction and live public Sol queries on 2026-10-11. Distance uses its special min/max filter; responses outside the requested radius are rejected. Reports retain source endpoint, retrieval/expiry and source record dates. Ring signals and market observation timestamps are distinct from general record updates. Searches do not upload journals or save searches on the provider.

Pristine arrival filtering was checked on 2026-10-12 against [Spansh reserve-level metadata](https://spansh.co.uk/api/bodies/field_values/reserve_level) and live exact-system body searches. Sol returned no pristine bodies; LAWD 26 returned a pristine Metal Rich ring with actual Rhodplumsite and Serendibite counts and original ring-signal dates. Exact system-name filtering and a positive distance ceiling avoid the provider's zero-ceiling behaviour; normalization rejects neighbouring or non-pristine rows. Local pristine evidence comes from original journal Scan Rings/ReserveLevel joined with positive SAASignalsFound ring counts. Neither ring composition nor HGE faction rules establish confirmed opportunities. [EDCoPilot's feature list](https://www.razzafrag.com/featurelist) describes arrival HGE candidate announcements; FrameShift's requested confirmed-only alerts wait for actual journal discoveries.

Outfitting station searches were checked against Spansh's own field metadata/client and live public Sol queries on 2026-10-12. Module filters combine name, class and rating; returned station stock is validated against the exact FDev `ed_symbol` and regular category, preserving `outfitting_updated_at` independently of retrieval. Standard and SCO FSD stock were checked separately. Broad names or shared reward symbols alone do not establish the requested variant. Source reports may be stale or incomplete; nearest means nearest exact report within the requested radius, with bounded paging.

Eight conservative HGE candidate rules and the G5-engineer-reputation progression-roll defaults reference the [NEWP engineering guide](https://newp.io/engineeringguide), checked 2026-10-11. Faction matches use primary/active states and the same faction's allegiance; pending/recovering states do not qualify. Rules do not establish actual signal spawns or guarantee drops. Trader ratios reference the [EDDiscovery materials/trader guide](https://github.com/EDDiscovery/EDDiscovery/wiki/4.-Material-Trader-Panel).

The 38 engineer references are bounded paraphrases from [Inara engineer listings](https://inara.cz/elite/engineers/), checked 2026-10-11. This is a bundled reference, not an Inara account/API adapter. Journal EngineerProgress establishes access; partial rank checks and local pin plans do not prove the full unlock process.

On 2026-10-12 the public Inara engineer page was read in a browser without a visitor challenge, after direct scripted requests returned an access check. Its 38 displayed ship/Odyssey portrait assets were exported and bundled under `public/engineers`; `data/engineer-media.json` retains exact page/asset URLs, retrieval time, sizes and SHA-256 hashes. [Portrait notices](../public/engineers/NOTICES.md) retain ownership attribution. The app makes no runtime requests for these images. Current Inara unlock facts distinguish ordinary engineer delivery requirements from Odyssey unlock actions and separate onward referral donations. Partial donations/task completion remain unknown; journal EngineerProgress establishes Unlocked status.

Odyssey BackpackChange semantics and duplicate consumable/pickup notifications were checked against the [Frontier journal manual v34](https://hosting.zaonce.net/community/journal/v34/Journal_Manual_v34.pdf) and EDCD/EDMarketConnector's public event handling. FrameShift implements its own reducer; no EDMC source is redistributed.

SLEF interoperability follows the [Inara ship loadout exchange specification](https://inara.cz/elite/inara-impexp-slef/). Unknown/partial imports stay explicitly incomplete. The basic unengineered shield mass curve references [Coriolis calculations](https://github.com/EDCD/coriolis/blob/master/src/app/shipyard/Calculations.js); combat/engineered parity is not implied.

AI prose explains bounded read-only records. Its proposals produce reviewable local starter drafts, without changing inventory/game state. Offline argument/proposal tests do not establish paid-response factuality.

## Powerplay portraits

Powerplay's My Power portraits were bundled on 2026-10-27 from the displayed image assets of the public [Inara power directory](https://inara.cz/elite/powers/), with Zachary Hudson retained separately for historical/Legacy pledges. `data/powerplay-media.json` records all 13 exact profile/asset URLs, sizes and SHA-256 hashes. [Portrait notices](../public/powers/NOTICES.md) retain ownership attribution. The app selects the image from the user's journal-recorded pledge and loads it locally; system controllers and search filters do not set personal pledge artwork.

## Ship visuals

On 2026-10-12 public EDSM system responses supplied finite home-system coordinates for all 38 engineer references. `data/engineer-systems.json` preserves original names, IDs, coordinates, coordinate-lock status, retrieval date and exact source URLs. Distances are computed locally from the selected commander's last journal position; actual journal coordinates take precedence over the pinned reference. No commander or journal data is transmitted for these calculations.

48 matching ship photo types were bundled on 2026-10-12. 47 were collected from the main hull image on [Frontier's public ship pages](https://www.elitedangerous.com/equipment/starships/anaconda), matching names and journal/catalog aliases, rather than store paint packs. The Cobra Mk IV uses the main image of its [public Inara profile](https://inara.cz/elite/ship/26/), exported from the browser after direct page requests returned an access check. `data/ship-media.json` records each profile/image URL, hull symbols, size and SHA-256; `public/ships/photos/NOTICES.md` retains attribution. These are Frontier game/reference images, not 3D assets or the commander's actual paint job. All images are local at runtime, with no provider/account access needed. The Cobra Mk IV source is 400×400; the other photos generally use larger official images.

48 hull illustrations in `public/ships` come unchanged from [Elite Dangerous Almanac Core](https://github.com/Elite-Dangerous-Almanac/Almanac-Core/tree/5da3bfca20aba4bb39332628e220ea2acb5dbcd9/assets/ships), pinned revision `5da3bfca20aba4bb39332628e220ea2acb5dbcd9`, retrieved 2026-10-11. These are vector illustrations of Frontier's hulls, not interactive meshes. The upstream [notices](../public/ships/UPSTREAM-NOTICES.md) and [license](../public/ships/UPSTREAM-LICENSE.txt) are retained with the bundled assets. Game imagery is used for non-commercial purposes under Frontier's media-usage terms; the upstream MIT license does not relicense Frontier imagery. FrameShift Command is not endorsed by Frontier Developments.

The Three.js viewer imports user-provided GLB/STL files locally, mapped to the journal hull symbol. No game meshes are extracted or redistributed. Automated downloads from the investigated fan-mesh hosts were unavailable, so the app does not claim to ship a complete 3D hull library. A synthetic tetrahedron is used only in loader tests and is not packaged as ship artwork. Three.js's MIT license is retained in public/ships/THREE-LICENSE.txt and shipped with the app.

## Expanded Mining — verified 2026-10-12

[Spansh raw-material metadata](https://spansh.co.uk/api/bodies/field_values/materials), [ring signals](https://spansh.co.uk/api/bodies/field_values/ring_signals), [body signals](https://spansh.co.uk/api/bodies/field_values/signals) and [market commodities](https://spansh.co.uk/api/stations/field_values/marketplace) provide supported names. [FDevIDs commodity.csv](https://github.com/EDCD/FDevIDs/blob/master/commodity.csv) provides resource identities/categories. [Frontier 4.4.1.0](https://www.elitedangerous.com/news/updates/4-4-1-0) lists the 13 new surface-mining commodities and DSS planetary-mining-location support. Ring profiles reference the [NEWP mining guide](https://newp.io/mining) and represent candidate composition rather than observed commodity content. These references are pinned in data/mining.json; community names such as Void Opal use the provider’s exact identity, with plural journal aliases normalized locally.

Live Sol probes establish is_landable/materials.share and Planetary Mining Location signals, signals_updated_at, gravity in G, subtype and volcanism_type. A live multiple-ring-entry probe required both types; the correct type-array form returns either ring type. Exact Rhino site ores are absent from the body reports.

## Commodity markets — verified 2026-10-16

The 270 commodity identifiers/categories in data/commodity.csv and data/commodities.json are bundled from the public EDCD FDevIDs commodity.csv. No market prices are embedded in that catalog. Upstream: https://github.com/EDCD/FDevIDs/blob/master/commodity.csv. The inspected repository does not provide a separate license file; attribution does not assert a new license.

Spansh station search supplies bounded community price/supply/demand reports, source observation timestamps and system coordinates. The commodity integration verifies the response again locally. EDData's documented imports/exports interfaces (https://github.com/EDDataAPI/eddata-api, openapi.yml and router/api/commodities.js) use the same commander price viewpoint: buyPrice is what the commander pays and sellPrice is what they receive. The EDData endpoint was unavailable (HTTP 522) during initial live probing; the adapter is schema-tested and is never represented as a verified live quote when unavailable.

All backgrounds, station thumbnails and commodity illustrations reuse locally bundled assets. Station pictures are illustrative and do not claim to depict the actual named facility. No new AI artwork or remote-image dependency is introduced. Existing artwork and source notices remain unchanged.
