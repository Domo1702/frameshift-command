# System Search preservation audit

Baseline verified before editing: private master `0cb96237578c8a234153c3a329079065eea869ec`, stable public/private v0.8.0. Work is on `codex/system-search-intelligence-redesign`. Deliver an isolated local preview; no merge, tag, remote publication or production updater change is authorized for this feature.

## Existing boundaries

| Area | Existing behavior | Preservation plan |
| --- | --- | --- |
| App navigation | Internal `Live Galaxy` route labelled System Search; legacy Traders/Components page identifiers; shared sidebar | Remove only those two sidebar entries. Keep compatible route redirects, one scoped destination request contract and existing other pages. |
| Galaxy/Nearby | Exact EDSM system/station lookups; Spansh nearby systems, faction-state and trader searches with 50-row pages, 20-page bound | Reuse commands/cache/consent; replace vertically repeated presentation with selected-system workspace and compact modes. |
| Components | Local complete module catalog; category/size/text filters; exact FDevID-derived station stock matching and bounded nearest searches | Keep component names, identity validation, catalog statistics and seller logic; integrate Outfitting with manual reference, radius, rating and pad context. |
| Rust providers | Allowlisted EDSM system/stations/bodies/factions/sphere endpoints; validated Spansh queries; SQLite external_cache and throttles | Extend only verified provider fields, preserve all existing query kinds and separate observation/retrieval time. Local filtering must disclose bounded scope. |
| Journal | Commander system, known systems, station companion and surface observations; replay uses separate database | Prefer matching journal observations, retain source context, prevent cross-system station/faction joins and external requests during replay. |
| Ships Studio | `openStudioFeature` carries owner/demo/module identity; versioned drafts survive navigation | Adapt exact-component requests into integrated Outfitting without losing pending edits or drafts. |
| Other handoffs | Store page changes, market workspace requests, mining discovery context, HGE rules, Materials trader links | Preserve old destinations as aliases; add scoped system/station/module requests where context is known. |
| Artwork | Bundled console system/orbital/surface sets; shared station type matching; original images unchanged | Deterministic name-based selection for search; illustrative label; no Dashboard artwork mutation or remote image loads. |
| Preferences | Existing global favorites plus Commander-scoped Markets/Mining/Studio state | Add versioned per-Commander live/replay search preferences, cached workspace and local bookmarks/notes; preserve all existing keys. |
| Routes/map | Galaxy Map is a recorded-system directory, not a selected-system plotter; mission routing and market trade routes have distinct semantics | Offer honest Copy for Galaxy Map and a local destination itinerary using existing coordinate/route primitives, never in-game navigation writes. |

## Reference mapping

The clean screenshot governs a compact heading/filter toolbar, left selectable result list, right cinematic system banner, Overview/Stations row, Factions/Bodies row, Nearby Support and bottom actions. The popup reference governs a centered station dialog with image, identity, two-column factual blocks, service grid and two-column actions. Missing information stays Unknown; mock-up names, distances, counts and service claims are not data.

Primary native outer window 1200×960; also 1080×960, 1920×1080, 1600×900, 1366×768, 900×900, 760×1000 and supported minimum 560×600. Retain actual native/client dimension measurements and compare screenshots to both approved references.

EDSM's official API System v1 documents exact system stations/bodies/factions. Spansh's official search interface is inspected before adding fields. Unsupported power filters will remain explicitly unavailable. Both providers' search radius remains 1–100 LY for this feature, preserving existing ordinary-system/trader/outfitting bounds; HGE/Mining radii remain unchanged.
