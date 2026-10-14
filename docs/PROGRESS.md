# Implementation checklist — 0.2.7

### 0.2.7 - Station bar alignment

- [x] Align the station bar's right edge with the controlling faction name above, updating after font, window or faction changes.
- [x] Retain the background, station type/name layout and compact banner height.

### 0.2.6 - Station name fit

- [x] Size the station bar to its name, with recorded station type above and known arrival distance on hover.
- [x] Retain the background, narrow-window wrapping and compact overall banner.

### 0.2.5 - Station strip

- [x] Restore the framed station bar inside the compact system banner, with an orbit icon and local orbital-station artwork.
- [x] Retain journal station name, recorded type and known distance while preserving the reduced banner height and portrait readability.


Checked items have the bounded implementation and checks described in VERIFICATION.md. They do not imply exhaustive gameplay coverage or full calculation parity.

## Phase 1

- [x] Tauri Windows shell and installer
- [x] SQLite migrations and crash-consistent ingestion
- [x] Autodetection/manual journal folder, history and live watcher
- [x] Commander/system/ship dashboard, onboarding, isolated deterministic replay
- [x] Rotation, partial-line and restart verification
- [ ] Game-in-session QA, clean-machine installation and Windows 10 verification

## Phase 2

- [x] Materials snapshots/supported deltas and reconciliation
- [x] Recorded ships/loadouts/stored modules, engineer and mission state
- [x] Search/filter and durable commander selection
- [x] Cargo/backpack/ship locker, recorded ranks/reputation and estimated credits
- [x] Ownership-aware BackpackChange deltas, locker refresh preservation, supported Odyssey purchase/sale costs
- [x] Accepted mission stop ordering using known coordinates, optional EDSM lookup and explicit missing destinations
- [ ] Complete Odyssey transactions, suits/weapons planning and comprehensive verified acquisition recommendations

## Phase 3

- [x] Bounded catalog (47 hulls/970 modules/137 materials) and deterministic draft builder
- [x] Compatible fitting, priorities, mass/cargo/fuel/cost and FSD formula tests
- [x] Selected engineering multipliers, grade/experimental material recipes and editable remaining-roll budgets across grades
- [x] Eight role starters; save/duplicate/FrameShift JSON import/export/compare
- [x] Commander-scoped native build persistence and demo isolation
- [x] SLEF loadout import/export with unsupported/partial imports explicitly incomplete
- [x] Constrained base FSD/power-plant search for jump range under cost, cargo and power limits
- [x] Basic unengineered shield mass curve, boosters/reinforcements and bulkhead/hull strength
- [x] 38 sourced engineer references, journal rank checks and local pinned blueprint plans
- [x] Compatible recorded stored-module base fit reuse in drafts
- [ ] Complete current ship/module catalog and engineering/experimental calculation parity
- [ ] Advanced role optimization, engineered defense/resistance, DPS, thermal and fuel-aware route calculations
- [ ] Complete unlock validation and reuse of recorded engineering modifiers

## Phase 4

- [x] EDSM adapter, validation, opt-in, throttling, six-hour cache and marked stale fallback
- [x] Spansh read-only radius searches (1–100 LY), bounded paging, typed filters, separate opt-in and cache
- [x] Nearby trader categories/pad filters and material conversion simulator
- [x] Remote system faction states and conservative eight-material HGE candidate rules
- [x] Journal-confirmed HGE expiry and ring hotspot observations
- [x] Nearby reported mining hotspots; positive-demand selling markets with observation-age filtering
- [x] Source/retrieval/observation distinctions and explicit prediction uncertainty
- [ ] Multi-provider disagreement reconciliation, broader commodity search and comprehensive market ranking
- [ ] Inara account integration, if a required capability has documented API support; public galaxy search is provided by Spansh

## Phase 5

- [x] Text-only optional Responses integration, Windows credential storage and separate consent
- [x] Bounded read-only local system/inventory/ships/engineers/missions/observation tools
- [x] Catalog, saved-build and consented cached-galaxy tools
- [x] Reviewed deterministic starter draft proposals; applying opens the planner, saving remains explicit
- [x] Offline tool/proposal factuality boundaries and unknown/draft validation
- [x] Dashboard arrangement/visibility/size persistence, saved layouts and compact/session topmost
- [x] Diagnostics, backups, installer and documentation
- [ ] Fresh external searches directly from AI, complete calculation tools and paid-response factuality evaluation
- [ ] Live paid API, real-key persistence and actual gameplay verification
- [ ] Publisher signing and physical second-monitor QA

## Display and ship models

- [x] Portrait rail navigation, saved text scaling, stronger contrast and always-visible system details
- [x] 48 hull illustrations and per-hull local GLB/STL viewer with rotation/zoom/reset
- [x] Browser and native viewer checks
- [x] Shared fitted/stored/catalog component naming, armour localization tokens, readable slots/engineering and journal ship aliases
- [x] Material cards grouped by type, combined Grade 1–5/search/favorites filters, stock bars and planned shortages; trade planner relocated into Materials
- [x] Stored-module type filter, removed storage-slot labels and hours/minutes transfer estimates
- [x] Consistent class/rating name prefixes and combined type/size filtering; redundant Size column removed
- [x] Dashboard material-type switching, persisted adjustable replenishment targets and live low-stock reminders with unknown quantities preserved
- [x] Component type/size/search filters, Category removed, nearest reported exact outfitting sellers from journal position, system copy, source dates and portrait column layout
- [x] 38 offline Inara engineer portraits on progress/reference cards, invited unlock requirements and locations, separate Odyssey unlock/referral facts, and live Unlocked updates
- [x] Shared engineer portraits and compact invited unlock requirements on the dashboard widget, with live access updates
- [ ] Automatic verified 3D hull mesh downloads (investigated creator hosts were unavailable to automated access)

- [x] Monitor-reference command dashboard, inset system intelligence, matching panel proportions, responsive chrome/artwork, retained controls, prior-layout migration and journal-origin trader lookup

## Remaining external verification

- No user API key or publisher certificate was supplied.
- Active gameplay, clean Windows installation, Windows 10 and physical monitors need direct QA.
- No verified downloadable ship mesh library is bundled.
- Internal advanced calculation, complete event/catalog coverage and AI work remain unchecked above.

### 0.1.14 — Nearby Signal Sources

- [x] Retain all FSSSignalDiscovered types rather than only HGEs; track NavBeaconScan evidence.
- [x] Scrollable keyboard-focusable dashboard list with reported threat/name and expiry.
- [x] Scope observations to the current visit; clear on location/session changes.
- [x] Keep HGE Finder and assistant HGE observations filtered to HGEs.
- [x] Recover previously imported signals once from retained raw events, preserving inventory/checkpoints/preferences.

### 0.1.15 — Startup signal ordering

- [x] Preserve current-session discoveries that precede Location; buffer unresolved system addresses.
- [x] Signal projection version 2 recovers entries erased by the previous Location reset, including existing 0.1.14 installations.
- [x] Prefer localized USS type over the generic Unidentified signal source label.

### 0.1.16 — Beacon to supercruise

- [x] Track SupercruiseEntry/Exit in the same visit without replacing system/faction/scan data.
- [x] Auto-select USS after beacon-to-supercruise; keep All available and show new discoveries with HGE first.
- [x] Explain the waiting state when the journal has no USS discoveries, even if the in-game navigation panel has entries.
- [x] Reconstruct flight context during the one-time signal projection version 3 upgrade.

### 0.1.17 — Copy HGE candidate system

- [x] Individual Copy buttons beside HGE Candidate systems search results.
- [x] Copy only the exact system name; success feedback and manual selection fallback.

### 0.1.18 — Automatic nearest HGE material candidates

- [x] Replace the dashboard signal pane with eight predicted material rows and system-copy controls.
- [x] Automatic fresh queries at initial location and each journal jump, including off-dashboard.
- [x] Canonical shared rules, six grouped requests, combined alternative states, 5,000 LY radius and same-faction validation.
- [x] Abort obsolete queued work; hide old-origin results after jumps/commander/consent/replay changes.
- [x] Preserve confirmed local observations in HGE Finder; display report dates, stale cache and unknown/no-match/error states.

### 0.1.19 — Saved HGE and Mining search ranges

- [x] 100 LY default with 250, 500, 1,000 and 5,000 LY presets.
- [x] Shared dashboard/manual HGE range; independent shared Mining tab hotspot/selling range, persisted locally.
- [x] Range changes replace automatic HGE context; mining remains on demand.
- [x] Matching conditions retained, with proximity and soft source-age ranking within the nearest page.
- [x] Signal observation dates for hotspots and market observation dates for selling; existing age/demand filters retained.
- [x] 54 frontend, 28 Rust and six focused browser checks; native live-provider/ranking/persistence/portrait verification and 0.1.19 installer.

### 0.1.20 — Expanded asteroid and planetary mining

- [x] Three mining views with 28 raw materials, 30 indexed ring-signal names, 34 ring profiles and 67 selling resources including all 13 new Rhino commodities.
- [x] Landable raw-body searches show actual reported percentages, gravity, volcanism and original body dates.
- [x] Rhino-body searches require real mapped mining-location signals; site ore contents stay unknown.
- [x] Ring-type candidates use the provider’s verified OR form and never claim confirmed hotspots.
- [x] Shared mining ranges, copy controls, bounded paging, consent/replay and source-age preference.
- [x] Local body composition and mapped signals merge with separate dates; upgrade backfill preserves inventory, credits and checkpoints.
- [x] 60 frontend tests, 30 Rust tests and five affected browser flows passed; native live-provider and portrait checks recorded with the 0.1.20 installer.

### 0.1.21 — Dashboard polish and HGE status

- [x] Clean, consistent widget headers and navigation; trader category controls moved into the body.
- [x] Source dates/cache states moved to hover or collapsed details; duplicate captions/footer metadata removed from the dashboard.
- [x] HGE material labels, system, distance, Predicted/Pinpointed and Copy; compact copy feedback preserves layout.
- [x] Pinpointed requires current-system/address journal evidence with a known unexpired lifetime; expiry and jumps revert it. Materials remain predictions.
- [x] Existing replenishment, invited engineer, ship viewer/planner, navigation, search ranges and saved layouts retained.
- [x] 64 frontend tests and six affected browser flows passed; native provider/status lifecycle and portrait/wide checks recorded with the 0.1.21 installer.

### 0.1.22 — Confirmed Tactical Beacon alerts

- [x] Selected second mockup, centred five-second countdown/dismissal on every page; no sound or focus transfer.
- [x] Only active live journal HGEs; predictions, imported discoveries, missing lifetimes and other systems stay silent.
- [x] Actual mapped hotspots joined to pristine local ring metadata; opt-in exact-system Spansh arrival reports.
- [x] Once per type per visit, history/replay/profile guards, leaving cancellation and persisted master toggle.
- [x] Ring/reserve journal backfill preserves inventory, credits and checkpoints.
- [x] 74 frontend tests, 31 Rust tests and two dashboard browser flows passed; native live-provider, exact five-second lifetime and portrait/wide evidence recorded.

### 0.1.23 — Engineer proximity and ship photos

- [x] Public home-system coordinates for 38 engineer references, with local distance calculation and explicit unknowns.
- [x] Distance bands and nearest-first ordering in the scrollable dashboard widget, commander progress and location/pin-plan lists; live jumps reorder all views.
- [x] Matching local photos for 48 ship types, original URLs/hashes/attribution retained.
- [x] 30-second alternation with existing artwork/imported models, pause/manual selection, image-error fallback and per-hull reset.
- [x] 79 frontend tests and five affected Edge browser flows passed, including the existing 3D viewer; native real-time, offline-image and portrait/wide verification recorded. Backend logic retains the previous 31-test result.

### 0.1.24 — Vertical-monitor dashboard polish

- [x] Full-HD portrait and smaller windows use a consistent card stack with larger text, headings and controls.
- [x] Economy, population, coordinates and controlling faction remain visible directly below the system name and update on jumps.
- [x] Full-width HGE panel with labelled range controls, no repeated origin, retained candidate names, distances, status and Copy.
- [x] Full hero artwork and ship images, photo controls underneath, readable material tabs and engineer rows without overlapping badges.
- [x] 79 frontend tests and seven affected Edge browser flows passed. Packaged native checks cover 1080×1920, 900×1600, 760×1400, 560×1000 and 1440×1000, actual Spansh candidates, range persistence and live jump details. Backend behavior retains the prior 31-test result.

### 0.2.0 — Signed application updates

- [x] Automatic startup/six-hour release checks, persistent notice with plain-text release notes and fitted portrait controls.
- [x] Install-on-click, download progress, native signature validation, error/retry states and single-operation guards.
- [x] Settings manual checks, last check time and saved automatic-check toggle; browser preview stays offline.
- [x] Verified public installer-only GitHub repository and static HTTPS feed; source repository remains private.
- [x] Protected local signing key/password, signed build helper and artifact-only publisher with checksum/ownership/monotonic-release checks.
- [x] 89 frontend tests, 31 Rust tests and five affected Edge flows passed. Native real-feed detection and verified download checks use isolated data. See UPDATES.md for the earlier test's unintended installer execution and resulting verification limits.

### 0.2.1 — Automatic nearby mining widget

- [x] App-level jump/range scans for all 30 indexed ring-hotspot commodities, including on other pages.
- [x] Shared Mining radius with HGE's five range choices; saved selection, scrollable rows, Refresh and system Copy.
- [x] Immediate mapped local rings, one nearby report per commodity, real count/reserve validation and explicit unavailable states.
- [x] Same functionality in the system inset and optional separate mining widget; full-width readable portrait panel.
- [x] Prioritized pristine arrival checks, paced background requests and prompt cancellation of departed contexts.
- [x] 101 frontend tests, 32 Rust tests and six affected Edge flows passed; native public-provider and isolated journal verification recorded.

### 0.2.2 - Approved dashboard layout

- [x] Separate full-width Active Missions widget below Current System, with scrollable destinations/rewards/deadlines.
- [x] Static current-hull illustration and recorded name in the system banner; dashboard Ship Builder removed.
- [x] Three remaining system insets; wider Materials/Engineers row and readable portrait stacking.
- [x] Active/saved layout migration preserves other preferences; Ships & Builds retains its tools.
- [x] 103 frontend tests, 11 affected Edge flows and isolated native journal/layout checks passed; signed Windows installer built.

### 0.2.3 - Engineer services and manual pins

- [x] Visible engineering types and maximum grades on progress/reference cards; specific Odyssey upgrades.
- [x] Manual module-specific pin records, custom notes, clear support and synchronized card lists.
- [x] Existing plans retained, per-profile/replay storage and failed-save/read protections.
- [x] Engineering-type search and normalized journal aliases; unambiguous weapon module options.
- [x] 108 frontend tests, nine affected Edge flows and native isolated persistence/layout checks passed; signed Windows build completed.

### 0.2.4 - Compact commander banner and arrival notices

- [x] Immediate journal-condition HGE prediction and mapped pristine mining notices, each three seconds with a queue.
- [x] Approximately 25% shorter responsive banner with commander name, credit balance and ship readings.
- [x] Current fuel/cargo range with explicit journal maximum fallback; observed engineered DPS and shield-capacity calculations.
- [x] Expanded journal credit transactions and idempotent credit-only recovery preserving inventory/checkpoints/preferences.
- [x] Unsupported stats stay unavailable; historical/profile/replay guards and notification focus retention remain.

### 0.3.1 — Approved dashboard and engineering release

- [x] Promote the reviewed cinematic dashboard and responsive half-portrait layouts.
- [x] Ship/Odyssey unlock graphs, evidence-aware requirements, shared blueprint budgets and persistent engineering goals.
- [x] Production identity/storage and the existing updater key retained; preview identities remain separate.
- [x] 136 frontend tests, 38 Rust tests, 13 Edge flows and eight production native window sizes passed with isolated synthetic data.
- [x] Updater installer signature verified offline with tampering rejected; artifact-only public publication and private source retention.
