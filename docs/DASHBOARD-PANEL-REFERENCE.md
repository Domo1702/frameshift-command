# Dashboard panels — attachment layout follow-up

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Private branch: `codex/dashboard-ship-console`. This follows the first console preview and implements the user's newer instruction to use the three cropped attachments as the panel layout reference. Preview version: **0.5.0-preview.2**. The preceding preview and its evidence remain available.

## Layout

- **Commander / Ship:** helmet portrait and Commander/rank/profile facts on the left; active hull identity and original matching ship artwork in the centre; six telemetry rows and Current Loadout on the right. The existing ship-art fallback chain is retained. Credits update through the existing ledger. Burst DPS and current system remain available. Current Loadout opens Ships & Builds.
- **Current System:** a decorative radar schematic on the left, large system identity and six icon-labelled facts in the centre, existing cinematic system art behind it, observed counts in the header and View System Details at the lower right. Copy remains beside the system name. The star action is functional and persists separately from page favorites. Coordinates and source time remain available in the compact footer/tooltip. The schematic is explicitly decorative, not a representation of surveyed orbits.
- **Station:** station type icon, name/star, station type/location and arrival distance across the top; faction/allegiance/government facts underneath; a six-column service grid; then a separate Available Traders & Services strip. The right of the panel shows existing type-compatible station or settlement artwork. Additional recorded economy, pads, state, transport and source data remain available. Unknown services are not fabricated to fill tiles.

The reference layout is retained at wide widths and adapts to safe stacked arrangements at narrow widths. At 1200×960 and 1080×960, the fuller three-panel arrangement can require **vertical scrolling** to reach AI search. This intentionally follows the user's latest request for the attachment's information layout; the first preview's compact all-four-sections-above-the-fold claim does not apply to this version. No horizontal scrolling, control clipping or forced text shrink is required. Larger text preferences remain supported.

The three supplied images are preserved under `artwork-previews/panel-reference/`. Their illustrative sample names, credits, rank, ship statistics, body counts and facilities are not used as live Commander data. Existing artwork gives the panels the same composition and visual language; it does not reproduce every pixel of the mock-up illustrations.

## Honest data boundaries

Cargo capacity, main fuel capacity, hull health percentage and rebuy cost use actual recorded Loadout fields. Jump range and shield capacity retain existing calculations and availability safeguards. Hull Integrity shows a recorded percentage, because the mock-up's current/maximum armour hit-point pair is not exposed by the existing telemetry. Shield Strength shows calculated maximum MJ; no remaining shield MJ is invented.

Combat rank uses the most recent valid Rank/Promotion record. Powerplay and squadron journal observations are retained and scoped per Commander; leaving either membership clears the displayed name. Missing membership observations stay Unknown. A Commander's allegiance is not inferred from the current system's allegiance. Local reputation uses the recorded MyReputation of the controlling faction where available. Loadout summaries list recorded modules instead of assigning an invented exploration/combat role.

Total body count comes from a matching FSSDiscoveryScan. Ringed-body and station counts are labelled **observed**, since recorded scans/signals are not a guaranteed complete census. Unrecorded totals remain Unknown. A generic Material Trader or Technology Broker flag still does not establish a subtype. There is no fabricated Combat Trader tile.

The scoped console metadata migration is now version 2. It backfills membership and survey observations from retained history without reapplying inventory or credit transactions. Existing current-system artwork selections remain stable across the migration and restart. Normal journal ingestion, provider consent, replay isolation, updater behavior, specialist pages and original imagery remain intact.

Journal field semantics follow [Frontier's Player Journal manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf), particularly Loadout, Powerplay, SquadronStartup and FSSDiscoveryScan. No new external provider or paid AI request is required.

## New portrait asset

`public/art/console/commander-helmet.webp` is an additive original image created with the built-in image-generation tool. It is a **generic helmet illustration**, not the user's actual character portrait. The source is retained in the generation library, and the runtime copy is optimized locally. [Asset provenance and exact prompt](../data/console-portrait.json).

All previous ship, station and system art is reused. Original files are not overwritten. `node scripts/dashboard-assets.mjs` verifies the earlier preservation manifest; regenerated regression screenshots are retained recoverably in a Git stash so the original references remain unchanged.

## Validation and preview

The final build receipt records the source commit, artifact hashes and completed test counts. New checks cover actual and missing Commander telemetry, stale promotion handling, survey scoping, membership transitions and profile isolation. Browser tests cover the new column layout, service groups, persistent stars, copy/navigation, large text, safe scrolling and all existing specialist features. Native acceptance continues to use synthetic journals and separate preview storage.

Completed results: **311 frontend tests**, **43 backend tests**, **42 browser tests**, a further **five focused refresh/favorites/responsive checks**, and **nine native Windows sizes** passed. TypeScript and the optimized Windows installer build passed. All 443 original preservation entries remain unchanged. The native measurements distinguish requested outer dimensions from actual client dimensions, including 1200×960 → 1184×921 and 1080×960 → 1064×921.

- [Build receipt and final test results](dashboard-panel-reference-build.json)
- [Native Windows measurements](dashboard-panel-reference-native-verification.json)
- [Commander panel](screenshots/panel-reference/banner-wide.png)
- [All three implemented panels, stacked from actual browser captures](screenshots/panel-reference/implemented-panels.png)
- [Current System panel](screenshots/panel-reference/system-wide.png)
- [Station panel](screenshots/panel-reference/station-wide.png)
- [Primary 1200×960 native window](screenshots/panel-reference/native/window-1200x960.png)
- [1080×960 native window](screenshots/panel-reference/native/window-1080x960.png)

The test installer is `.tools/console-preview/FrameShift Command Console Preview_0.5.0-preview.2_x64-setup.exe`. It updates only the isolated Console Preview identity (`com.frameshift.command.console-preview`), keeping production separate. Preview automatic update installation remains disabled. To return to production, close Console Preview and open the installed production app; production data does not need to be removed or restored.

The installer is unsigned. External provider responses were exercised through contract fixtures; actual paid AI calls, the user's real character portrait and other physical-monitor/DPI configurations remain outside this automated validation. No public release, production update-feed change or master merge is part of this follow-up.
