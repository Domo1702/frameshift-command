# Powerplay 2.0 Intelligence — v0.10.1 Preview 1

This private test build extends **Operations → Powerplay** on the shared `preview` branch. It retains Explorer, Exobiology, the command dashboard and existing local Powerplay My Power/Systems/Targets/Strategy views. Stable `master` and the public v0.10.0 downloads/updater channel are excluded from this preview promotion.

## Implementation

The new **Intelligence** view contains journal Commander/pledge/rank/merit status, an exact-name or proximity community search, a selectable/copyable system table, integrated details, separate current-system journal/community observations and explicit contradiction notices. Choose a Power without changing the in-game pledge. Provider pagination is explicit: up to 25 distance-ordered records per page, with radius and available filters applied locally. There is no claim that one page covers a whole radius.

Details retain the provider system ID, general system update time, retrieval time, cache expiry, tier progress, reinforcement and undermining when reported. A detailed exact-system refresh can retrieve acquisition-conflict fractions. Missing controller, vulnerability or timestamps remain unavailable. Neither missing reports nor null controllers establish unclaimed territory. No objective scores, vulnerability thresholds or automated Galaxy Map entry are invented.

Settings reuse existing backend preferences: enable Intelligence, opt into EliteHub, preferred Power, automatic refresh, normal/significant journal alerts, radius, optional key and scoped community-cache clearing. Keys use Windows Credential Manager (`EliteHubVault`, under the existing Preview/production app identity) and are never returned to the renderer, saved in SQLite or logged. Anonymous requests require no key.

Automatic current-system lookups run after arrival while watching, and when opening Intelligence, subject to a ten-minute cache. Request promises are deduplicated; obsolete contexts are discarded. Backend gates consent, active Commander, replay/Legacy mode and current location before and after the request. Cache clearing invalidates in-flight results. Each operation makes at most two bounded requests, with five-second pacing, 15-second per-request timeouts, a 2 MB response cap, no redirects, bounded exponential backoff and Retry-After/rate-limit-reset handling. Cached results preserve original timestamps and are labelled Cached. At most 200 searches are retained. SSE and journal uploads are not implemented.

Yellow journal rank/merit changes and red, newly observed same-system controller/state changes use the existing in-app notification queue for three seconds, defer behind arrival notices and suppress duplicates/history/replay. Powerplay notices stay in the app; the existing Explorer game overlay settings and delivery remain intact. New arrivals are not treated as proof that a previously visited system changed. No strategic alert is inferred from a generic community updatedAt timestamp.

The optional opportunities area explicitly reports insufficient vulnerability evidence; an exact record's acquisition-conflict fractions are displayed as reports, not priorities. Old local support-network scenarios remain clearly separate from community facts.

## Provider verification

Verified 25 October 2026 against the live public schema and anonymous endpoint:

- Project/documentation: https://github.com/jovanblazek/elitehub-vault
- GraphQL: `POST https://vault.elitehub.eu/graphql`, JSON `query` and `variables`.
- Optional authentication: `X-API-Key`; no key for baseline usage.
- Actual roots: `powerplayPowers(first:20)`, `systems(first:1,condition:{name:...})`, `systemsByDistance(referenceSystemId:UUID!,first:25,condition:SystemCondition,after:Cursor)`.
- Actual fields: `id`, `name`, `systemAddress`, `x/y/z`, `updatedAt`, `controllingPower.name`, `powerplayState`, `powerplayStateControlProgress`, `powerplayStateReinforcement`, `powerplayStateUndermining`, `powerplayConflicts.nodes.power.name/conflictProgress/updatedAt`, `pageInfo.hasNextPage/endCursor`.
- Verified conditions: `controllingPowerId`, `powerplayState` (list). Exact names use equality; there is no invented server substring search. Distances are calculated from returned coordinates.
- State enum: Unoccupied, Stronghold, Fortified, Exploited. No dedicated vulnerability or change-history field is exposed. Generic system updatedAt is not a Powerplay-specific observation timestamp; timezone-less API UTC timestamps are normalised with Z and retain that qualification.
- Anonymous introspection, the twelve-Power list, exact Cubeo lookup and 25-row nearby lookup returned HTTP 200. The independent compiled Rust adapter also returned 25 genuine reports and twelve Powers.
- The provider calls Arissa `A. Lavigny-Duval`; the adapter accepts that verified alias without changing journal pledge identity.
- A nearby query with nested conflicts for all 25 systems was rejected HTTP 400: query cost 12996.875 exceeded 5000. The implementation instead uses a lower-cost list and bounded exact details. A synthetic invalid key returned HTTP 401. No valid-key quota upgrade was tested.
- A controlling-Aisling filter was accepted but returned zero reports. Cubeo had Stronghold/progress/counters and a null controller. These limitations are preserved, not repaired by guessing. Returned data is community coverage, never an exhaustive galaxy index.
- Observed anonymous headers included `x-ratelimit-limit: 30`, remaining and reset. The public README does not promise a fixed universal allowance; the client respects server backoff and does not assume that all keys share a quota.

SSE is documented at `GET https://vault.elitehub.eu/realtime/sse`, requires an API key and routing/event parameters, and has per-key connection limits. It is deferred; GraphQL works without it. No authenticated SSE connection was opened.

[INTRA](https://iniv.space/intra/api/) documents POST searches oriented toward massacre-mission Shop/Arena systems, proximity bias and an eleven-Power filter. Its documented `{ "ver":1 }` no-op returned HTTP 200 and `Nothing requested`. It does not supply the missing PP2 vulnerability/control history needed here; integration is deferred rather than represented as complete PP2 intelligence.

[EDDN](https://github.com/EDCD/EDDN) remains a possible future community-stream adapter; it is not a searchable historical provider and this preview builds no duplicate galaxy database or transmitter. [EDPowerPlay](https://edpowerplay.com/) remains an external reference only. No restricted endpoints, third-party application source, portraits or strategic algorithms were copied. The adapter independently implements the documented GraphQL protocol.

## Journal integration

The existing reader and Powerplay projection remain in use: Location/FSDJump/CarrierJump observations, Powerplay startup snapshots, pledge/defect/leave, PowerplayMerits TotalMerits/MeritsGained, PowerplayRank, and collection/delivery activity. Existing absolute-total reconciliation, duplicates, startup backfill, Commander switching, Legacy history and replay isolation remain authoritative. Collection quantities are not converted into fabricated merits. Source audit references: [existing schema report](powerplay-sources.md), [Frontier legacy manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf), and [EDCD current event documentation](https://github.com/EDCD/EDDI/wiki/Events).

## Packaging and manual test

Build with `npm run desktop:preview`. Canonical version: `0.10.1-preview.1`; UI/title: v0.10.1 PREVIEW. The normal combined identity remains `com.frameshift.command.preview`, production updates disabled. It upgrades the shared Preview, with separate production data and WebView storage. Journals stay read-only. No production version bump, public upload, master merge or updater-feed change is authorised by this task.

1. Close Preview, install **FrameShift Command Preview_0.10.1-preview.1_x64-setup.exe**, and launch **FrameShift Command Preview**.
2. Connect your usual journal folder and verify the Commander/current system. Open **Operations → Powerplay → Intelligence**.
3. Expand its settings and enable **EliteHub community data**. Keep the key blank for anonymous access. Search using the full system name or a reference system; select a Power/state/radius as wanted.
4. Inspect source/retrieval times, null/Unavailable fields, source disagreements, Copy system/coordinates and provider pagination. Refresh system data for detailed conflict reports. Refresh/backoff may retain an explicitly cached result.
5. Turn automatic refresh off, return/restart and inspect available cached searches. Clear only the community cache, then confirm journal facts and saved plans remain intact.
6. With the app watching, gain merits/rank or observe a valid same-system change and check the three-second app notice. Test Commander/replay switching and the 1080 × 960 arrangement. Verify existing Explorer/Exobiology trackers separately.

To return to production, close Preview and launch stable FrameShift Command. Do not copy Preview databases into production. The unsigned Preview installer may require Windows confirmation. Clean-machine installation and real-game play/foreground acceptance remain manual checks; packaged executable tests do not claim those were performed.

## Validation, screenshots and remaining limits

The version-specific machine-readable acceptance files record final counts, packaging hashes, source commit and native measurements. Browser fixtures and journals are synthetic; genuine provider checks are recorded separately. Screenshots: [primary client](screenshots/powerplay-intelligence/client-1064x921.png), [wide client](screenshots/powerplay-intelligence/client-1904x1041.png), plus all other requested client sizes in that folder. Native captures and test receipts are included after packaged acceptance.

Before public promotion: user acceptance of genuine personal journal transitions, provider coverage/null controllers, anonymous usage limits, optional valid API-key operation and normal install/upgrade. Dedicated vulnerability/history data, authenticated SSE, comprehensive community territory and EDDN ingestion remain unavailable/deferred. Existing bundle-size/config-loader advisories remain. Stop at private Preview delivery.

## Final private acceptance record

Application code commit: `3ba28b62902b990362a4e48aed882ed386cca31f`; provider/evidence commit: `f68d79c09288802b9e6e3be2304387f936c26963`, both on `preview`. The documentation/delivery commit follows these without changing the packaged application.

Passed: TypeScript; 427 frontend tests across 57 files; 82 backend tests (plus one separately invoked genuine anonymous API check); 120 distinct browser regressions across the full suite and targeted reruns; new packaged Powerplay acceptance; and all 11 existing packaged Explorer workflows with 43 capture operations. The packaged notices measured 3,061 ms (yellow) and 3,011 ms (red). Both the 1080 × 960 and 1920 × 1080 native windows had no page overflow; browser client layouts covered 1064×921, 884×861, 744×961, 1350×729, 1584×861, 1904×1041, 1064×1881 and the existing minimum 544×561.

Initial browser attempts included an outdated provider-message assertion, live-edit hot-reload interruptions, and Windows UNKNOWN failures opening existing documentation PNG files. The assertion was updated for the new feature, source edits stopped during acceptance, and remaining screenshot writes were redirected to an ignored fresh QA output directory with a local harness preload. Captured bytes and UI assertions were unchanged. The final sequential full run passed 115 tests; one output rerun then passed and the remaining four passed with fresh output routing. No unresolved application assertion failure is claimed.

Packaged testing also exposed a duplicate-system-name lookup issue; the fix now prefers SystemAddress, has a focused regression and passed the packaged red-alert check. Tests use synthetic journals and genuine public system-only EliteHub queries separately. No real-game play session or normal installer execution is claimed.

[Consolidated acceptance/build receipt](powerplay-intelligence-verification.json) · [Packaged Powerplay acceptance](powerplay-intelligence-native-verification.json) · [Retained Explorer workflows](powerplay-intelligence-explorer-native.json) · [Native primary screenshot](screenshots/powerplay-intelligence/native-vault-primary-1080x960.png) · [Native wide screenshot](screenshots/powerplay-intelligence/native-vault-wide-1920x1080.png).

Modified areas: new Rust `powerplay_provider` and `powerplay_intelligence_desktop` modules and command registration; TypeScript evidence/prefs/request service; Powerplay Intelligence/settings/runtime components and scoped CSS; existing Powerplay navigation, Settings and notification queue; Preview configuration; browser/synthetic fixtures and native smoke script; version-specific reports and screenshots. Production configuration, journal-reader files and existing database migrations are unchanged.
