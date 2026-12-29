# API configuration and privacy

## Commodity searches

Nearby searches use only opted-in Spansh and EDData. Combined requires both permissions. Local Only sends no query. Search requests include the reference system, commodity and market filters. Observations retain their original age even when retrieved from cache. Saved station-specific EDSM searches open in Local Only.

## Application updates

Software update checks run on startup and every six hours by default, independently of galaxy/AI consent. Settings → Application Updates can disable automatic checks or run a manual check. Requests go to the public GitHub installer feed and download assets, without commander names, system locations, inventory, journals or credentials. No user GitHub token is required or bundled. Installing requires Update now; artifacts must pass native signature verification. See [update distribution and signing](UPDATES.md).

## EDSM

Engineer distances use bundled public home-system coordinates in `data/engineer-systems.json`, with the current/known journal coordinates taking precedence. This calculation makes no runtime EDSM request and does not require the external lookup opt-in. Ship photos are also local assets; the 30-second slideshow never scrapes a site or shares ship/commander data during play. `scripts/sync-visual-references.mjs` is an explicit maintenance operation using public system names and public ship pages only.

Enable **Settings → Allow EDSM system lookups**. Public endpoints need no user key. Requests send the queried system name and, for nearby searches, a radius bounded to 1–100 LY (default 50). Commander identity, inventory and journal history are not uploaded. Results cache for six hours, with throttling and explicitly marked stale fallback. Disabling consent blocks lookups and cached access.

## Spansh

Enable **Settings → Spansh nearby searches**. No key is required. A search shares only the reference system and selected filters, such as radius, faction state/allegiance, trader category, commodity and station access. Ordinary searches are on demand; the dashboard automatically searches HGE candidates at the initial journal location and each recorded jump, even on another page. All external searches are disabled during simulated replay.

The dashboard Mining Hotspots widget also automatically searches all 30 indexed hotspot commodities from the current journal system at startup, on jumps and after a saved Mining-range change. It sends one paced body search per commodity and selected radius, sharing no commander/inventory/journal history. Local mapped rings require no network request. Arrival evidence takes priority over background mining work; disabling Spansh cancels queued work and removes community rows. See NEARBY-MINING.md.

The allowlisted public search endpoints are [stations](https://spansh.co.uk/api/stations/search), [systems](https://spansh.co.uk/api/systems/search) and [bodies](https://spansh.co.uk/api/bodies/search). POST performs a read-only search; the separate saved-search endpoint is never used. HGE requests use canonical supported material rules. HGE, hotspot, ring-candidate, planetary-raw, Rhino-location and selling-market requests accept only 100, 250, 500, 1,000 or 5,000 LY, with 100 LY as the UI default. Other requests stay within 100 LY. Requests are bounded to 50 results per page, 20 pages, 8 MB responses and a 25-second timeout. Searches are throttled across Spansh queries. Ordinary reports cache for one hour; market and component outfitting searches for 15 minutes. Cache lifetime is separate from the record observation date. Opt-out blocks cached access too.

When confirmed opportunity alerts are enabled, a live arrival also searches bodies in that exact current system for pristine reserves and actual mapped ring signals. The query includes an exact system-name filter plus a positive 1 LY ceiling because a zero ceiling is treated as unset by Spansh. Returned bodies must match the current system and zero distance. It shares only the system/filter fields, uses the same paced queue, and stops at the first mapped match or 20 pages. Startup, disabled alerts and replay do not initiate arrival searches. HGE alert decisions use local journals only, never Spansh candidate reports. Turning off Spansh removes community mining evidence from active alerts; local mapped alerts remain available.

Components searches are initiated per row with **Find nearest**, using the selected commander's latest journal system. The backend resolves the module through the bundled catalog/FDevIDs, sends combined name/class/rating filters, and retains only station rows reporting that exact `ed_symbol`, class, rating and regular category. Results sort by distance; broad provider matches without the exact variant offer bounded continuation. Pre-engineered rewards and unidentified modules are excluded from outfitting claims. Station availability/access remains community-reported. Clipboard writes occur only when the user presses Copy; only the system name is written.

No Inara credentials or account integration are requested. No Inara/EDDN submission, commander upload or scraping of a logged-in session is implemented.

## OpenAI

1. Obtain an API project key with access to the selected model.
2. Enter it in **Settings → Store key securely**. Rust uses Windows Credential Manager, service `com.frameshift.command`, account `OpenAI`. Keys are absent from SQLite, browser storage and build files. **Remove key** deletes the credential.
3. Enable separate **Allow on-demand AI sharing of commander context**.
4. Choose `gpt-6-luna` (default) or `gpt-6.1-sol`, then submit a question in AI Search. Usage is billed to your API account; game events do not initiate requests.

The [Responses integration](https://developers.openai.com/api/docs/guides/function-calling) uses `store:false`, bounded tool rounds/output and a timeout. Submitted questions and requested records can be sent to OpenAI. This setting does not establish zero provider retention; account policies still apply.

Tools expose the selected commander's bounded local system/inventory/ships/engineers/missions/observations, catalog search, saved drafts and consented cached galaxy reports. These reports remain cached and preserve source/retrieval metadata. Catalog costs do not establish station stock; drafts do not establish ownership. Fresh external searches and arbitrary full-build evaluation are not AI tools yet.

The assistant may propose a known hull/role/name. Native and frontend validation construct a deterministic starter draft for review. **Apply draft to planner** opens it locally; the user must save separately. No tool changes inventory or saved builds automatically. There is no speech, microphone or game control.

Paid execution, real-key round-trip and actual response factuality remain unverified. For failures check consent, key/model access and connectivity. Local features remain available with AI disabled.

Automatic HGE searches share six condition groups across eight material rows. Multi-state alternatives (None/Election, War/Civil War) are combined on the same faction. Only matching, permit-free records within the selected range can become dashboard candidates. The provider returns nearest records; the client ranks the returned page by distance with a soft source-age penalty. HGE uses general system updated_at, hotspots use ring signals_updated_at and markets use market_updated_at. This does not establish freshness of every faction condition or a spawn probability. Requests are paced at 1.6 seconds minimum and use fresh queries on each jump; provider failure may expose explicitly dated stale cache. Material inventory and commander records are not sent.

Mining query names and filters come from data/mining.json, pinned to public Spansh field metadata, FDevIDs commodity identifiers and Frontier surface-mining release notes. Ring candidates use one rings entry containing an array of types (OR); multiple ring entries would require all of those types. Raw requests use is_landable and a positive materials percentage; normalization validates the actual returned share. Rhino requests require a positive Planetary Mining Location signal and landability, without inferring site ore contents. Returned materials/signals/landability/gravity/subtype/volcanism retain original source dates. Raw body updates are general record timestamps. All new body searches follow existing consent/replay/cache/throttle/response bounds.
