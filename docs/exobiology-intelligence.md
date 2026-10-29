# Explorer Exobiology Intelligence — Preview.6

Current matching update: [Preview 0.10.7.1 required-condition audit](exobiology-required-context.md). Automatic species names now require known, compatible environmental context; personal and community observations remain independent. The interface description below records the original increment.

This increment enhances **Operations → Explorer**, on the shared private `preview` branch. It retains Explorer routes, imports/exports, journal history, body details, organic sampling, surface trackers, Powerplay and the dashboard material collection notice. It creates no additional source branch, sidebar module or application identity. Production master and public updates remain unchanged.

## Implemented interface

The existing Explorer Overview now contains Current System and the selected route, followed by Exobiology Intelligence, in-place Body Analysis and Recommended Next Stop. Body selection, Known/Predicted/Confirmed filters, value/body/signal/evidence sorting, clipboard actions and saved in-app targets work without game input. A target is an application preference, not an injected game waypoint. Full route management and the existing Exobiology sampling workspace remain available.

Landscape windows show the eight-column table and an independently scrollable analysis panel. Compact windows use larger cards; narrow windows stack information and actions. All seven requested outer-window arrangements and the minimum window were checked using client dimensions after native title-bar allowance. Browser captures are in `docs/screenshots/exobiology-intelligence/`; native captures and actual dimensions are recorded in `exobiology-intelligence-native-verification.json`.

## Real observations versus derived information

| Label | Evidence |
| --- | --- |
| Species Confirmed | Local `ScanOrganic` identifies the species. Completed sampling is a separate flag. |
| Signals Confirmed | Journal FSS/DSS signal count or DSS genus; neither identifies a species. |
| Known from Community | A body-specific Canonn Codex/organic sighting, not a personal discovery. |
| Predicted | Published environmental conditions match; presence/variant remain unconfirmed. |
| Unknown | Required physical inputs, supported species rules or prices are unavailable. |

Journal physical fields take precedence over community metadata. Community counts do not replace local signal counts. Retrieval time is never presented as discovery time. Biological activity does not imply all possible species occur. The interface does not infer terrain maps from thematic artwork.

## Prediction and valuation

`data/exobiology-rules.json` contains 21 independently implemented factual occurrence rules from [DSN's published conditions](https://ed-dsn.net/en/conditions-of-emergence-of-exobiological-species-on-planets-a-atmosphere-fine/), accessed 24 October 2026. The shared TypeScript and Rust engines require explicit landability and a recorded thin atmosphere, then apply each rule's supported atmosphere, body class, temperature, gravity and arrival-distance conditions. A journal zero biological count or a DSS genus list excluding the candidate suppresses it. Temperature ranges use conservative open endpoints. A genus match strengthens the evidence label without confirming the species. No percentage probability is assigned.

This replaces the original personal-analogue model in the existing biological prediction helper. It does **not** claim universal coverage. Regional, nebula/star-dependent rules and organism colour variants are deliberately unsupported; unsupported organisms remain unknown rather than using guesses. Atmospheric composition, pressure and volcanism remain visible for assessment; they are not invented as extra eligibility thresholds.

Prices remain separately maintained in `data/exobiology-reference.json`, derived from the pinned [Apache-2.0 EDDI species reference](https://github.com/EDCD/EDDI/tree/d3b964ea7c8bb959ad6537f55b308f293a326905/DataDefinitions) and cross-checked against [DSN Vista Genomics values](https://ed-dsn.net/en/vista-genomics-values/). Its existing licence is bundled. Legacy geological Codex entries such as Crystalline Shards are displayed as reports without a genetic sampling payout.

Candidate estimates use one maximum alternative per genus and are capped by available journal biological-signal slots. They are a partial opportunity estimate, not a guaranteed total. Journal-identified organisms retain their actual supported base values; completed samples are separated from remaining work. A conditional **additional 4× base** first-logged scenario is displayed separately, consistent with [EDDI's Organic bonus definition](https://github.com/EDCD/EDDI/blob/develop/DataDefinitions/Organic.cs) and the journal sale example. This is not an award or an inferred entitlement. First footfall and first-logged eligibility remain **Unverified**, including when community records are absent. Only actual journal `SellOrganicData` Value/Bonus entries count as confirmed earnings. Powerplay modifiers are not inferred.

Recommendations prefer outstanding journal-identified species, then body-specific community sightings, genus-supported candidates and broader environmental candidates; value, available arrival distance and survey progress break ties. Already analysed species do not outrank unfinished opportunities merely because their price was high.

## Community provider

The implemented read-only provider is **Canonn**, using the current system endpoint:

`GET https://us-central1-canonn-api-236217.cloudfunctions.net/query/codex/biostats?id=<SystemAddress>`

When a numeric address is unavailable, the documented `system=<name>` parameter is used. The response combines Spansh physical metadata with Canonn body-specific Codex/organic sightings. The adapter imports only `signals.biology` as sightings and **ignores `signals.guesses`**. Signal counts retain their reported provenance. It does not upload journals, identify the Commander or send credentials.

The published [Canonn endpoint declaration](https://github.com/canonn-science/Canonn-GCloud/blob/main/query/function/main.py) and response schema were inspected, along with the owning project's system augmentation. A public probe for HIP 36601 returned HTTP 200 with named biology on B 3; a public address-based Hermitage probe also returned HTTP 200. These establish endpoint/schema availability, not completeness of the galaxy catalogue. No Canonn implementation or artwork is copied into this application.

EDSM's existing body endpoint remains available elsewhere, but it is **not** presented as an exobiology species provider and this feature introduces no speculative EDSM biological endpoint.

Canonn permission is separate and **off by default**. Exobiology preferences use the existing Commander/replay-scoped Explorer workspace. Settings and the Explorer settings modal expose enable/disable, community use, environmental predictions, opportunities, minimum base value, automatic refresh, provider consent and cache clearing. Replay cannot perform external lookups. Queries validate exact system identity, use an 18-second timeout, bounded responses, six-hour SQLite cache, five-second global throttle and server Retry-After backoff. Cached data remains explicitly stale on errors. Disabling auto refresh uses cache only; manual refresh remains available. Clearing Canonn cache leaves journal data intact.

## Journals and notifications

Event names and fields were checked against the [Frontier Player Journal v37 manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf). Existing arrival, `Scan`, `FSSDiscoveryScan`, `FSSAllBodiesFound`, `FSSBodySignals`, `SAASignalsFound`, `SAAScanComplete`, `ScanOrganic` (Body, not BodyID), `CodexEntry`, `SellOrganicData`, routes and losses remain in the existing ingestion pipeline. No second journal reader or financial/inventory replay is introduced. Missing/partial/late events and address matching retain existing tests.

New opportunity summaries are derived when relevant fresh events update a body. Yellow notices indicate a documented high-value candidate; red notices require local species identification at the configured base-value threshold. Both last three seconds. A body/species/classification signature prevents repeated scans from spamming alerts. The native and app paths retain existing event notifications and queue rather than replacing them. App notices wait while a system HGE/mining popup is displayed. Historical imports, replay, inactive profiles and reconnect snapshots do not generate opportunities.

The existing game overlay uses the same delivery/position/size controls. Native opportunity acceptance is performed inside FrameShift with synthetic journal events; automated foreground-game acceptance remains a real-game user check, not a claimed pass.

## Validation and test instructions

TypeScript and the production Preview build passed. The full frontend suite passed **421 tests**, Rust **79 tests**, and the complete browser suite **115 tests**, including existing Explorer, sampling, routes, Powerplay and material notifications. Focused browser tests exercise consent, stale/offline reports, copying, saved targets/settings, live species promotion and system changes. Fake-clock tests verify each queued three-second display and coexistence with HGE/mining alerts. Native results, installer hash and screenshots are in the paired acceptance report.

Install **FrameShift Command Preview 0.10.0-preview.6** from `.tools/preview/delivery/`, close older Preview instances, then open the shared Preview and connect the Elite Dangerous journal folder in Settings. Journals remain read-only. In Explorer, FSS scan a body, map with DSS and collect organic samples; watch labels progress from environmental candidates to genus/signal confirmation and identified species. Select a body to inspect its source and valuation. Enable Canonn only if desired. Test with the provider off, then consent on; missing reports should remain unknown. Save an in-app target and restart to check persistence.

For game-screen alerts choose the existing Explorer game notification controls, use Test Notification, then verify a fresh supported high-value body/species with Elite Dangerous active in borderless/windowed mode. Confirm actual signals, species, environmental exceptions and Vista Genomics sale amounts in the game. First footfall is never inferred from an empty lookup. This task has not performed real-game discovery or sale validation.

Return to stable by closing Preview and launching the production shortcut. Preview uses `com.frameshift.command.preview` and its existing isolated data directory; uninstalling Preview does not require rolling back the stable database. No public release or production update-feed change is part of this increment.

Implementation commits: `f6ef0b7` (data/provider/rules) and `92d2857` (Explorer UI, notifications and preview packaging). Full test receipt: [exobiology-intelligence-verification.json](exobiology-intelligence-verification.json). The existing packaged Explorer regression suite also passed 11 workflows and 43 capture operations; see [native regression receipt](exobiology-existing-workflows-native.json).
