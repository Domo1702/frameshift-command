# Shared Preview channel

The combined patch development build uses branch **`2.0.1`** and the **FrameShift Command Preview** identity. It includes Navigation, Explorer, Exobiology, Powerplay, Live Mining, Combat Operations, offline voice announcements and the opt-in Tactical HUD. Earlier Preview sections record feature acceptance for their specific versions. [Phase 8 internal candidate guide](tactical-hud/PHASE-8-IMPLEMENTATION.md)

## Development handoff

- Routine development uses local verification; GitHub Preview installers are manually requested. See [local-first CI/CD](LOCAL-FIRST-CI.md) for VS Code tasks, validation and dispatch instructions.

- Start on branch `2.0.1`. Run `git status -sb` and `git log -1 --oneline` before making changes.
- The download label is **FrameShift 2.0 Preview**. Windows and Linux workflow downloads use `FrameShift-2.0-Preview-*` filenames. The 2.0.1 HUD hotfix candidate uses `2.0.1-rc.1` and the Preview identity is `com.frameshift.command.preview`.
- Use the current verified installers and receipts in `.tools/preview/delivery/Localization-L8/` on the build PC. The artifact manifest records the build revisions and SHA-256 values. [Artifact manifest](localization/LOCALIZATION_ARTIFACT_MANIFEST.md)
- Phase L8 delivered localization tooling and passed the Windows and Ubuntu reference checks. The five translations are available without native-speaker review (user decision, 2026-12-09); wording problems are fixed as testers report them. Interactive installer lifecycle, Linux desktop and audio, and physical game overlays remain open. Public distribution requires explicit approval. [Phase L8 report](localization/LOCALIZATION_PHASE_L8_REPORT.md) · [Release readiness](localization/LOCALIZATION_RELEASE_READINESS.md)

## Compact Settings

Settings opens to Journal Connection with the journal controls collapsed. Choose a category on the left and open one section at a time. On narrow windows, the category menu moves above the selected section.

## Elite Intel

The optional **Settings → Integrations → Elite Intel** connection lets Elite Intel open advertised FrameShift pages using one `frameshift_open_page` tool. It is off by default, uses the local `ws://127.0.0.1:7497` socket, requires a registration acknowledgement and retains the selected Commander and live/replay mode. Automatic reconnect and manual Connect/Disconnect are available. Elite Intel still needs the developer extension from the agreed brief; its chatter-only monitor cannot control pages. [Setup, protocol and checks](ELITE-INTEL.md).

## Compact Materials — current Preview

The approved 88-pixel material cards apply to Raw, Manufactured, Encoded, Guardian and Thargoid rows. Existing tabs, filters and family headings stay intact; cards keep the grade above the icon, a readable name and owned/maximum count without a progress bar. Known tradable material deltas now respect capacity, and a one-time retained-journal repair corrects earlier overflow before subsequent consumption. [Design, data handling and validation](MATERIALS-COMPACT.md).

## Simple route tracker — current Preview

Navigation now shows one clean Route Planner screen: import a completed Spansh JSON/CSV, save and track it, or keep it in the saved-route library. Progress, next-system copying and pause/resume remain; rename/export/progress corrections are tucked under Route actions. Separate planner modes, manual route forms, lookup forms and calculation options are removed from the workspace. Existing routes, progress, profiles, replay isolation and the optional HUD remain preserved. [Instructions, screenshots and verification](NAVIGATION-SIMPLE.md).

## Full-width My Ship — current Preview

The approved My Ship combat status panel spans the top of Live Combat. Hull artwork, last-reported hull, shield state, deployed hardpoints, selected fire group, power allocation, fuel/cargo and four live status chips sit above a grouped recorded-ammo table. Own-ship shield charge and firing consumption remain explicitly unavailable. Cards below retain their saved relative order and rearrangement controls. [Approved design, actual screenshots and checks](COMBAT-COMMAND.md).

## Combat sessions — current Preview

Combat awards and duration now persist through normal travel instead of restarting on supercruise. A running session cannot be cleared by pressing Start again. Retained completed summaries appear under History. Explicit reset cutoffs, ship/profile separation, mining boundaries and the movable panel layout are preserved. [Behaviour, installation and verification](COMBAT-SESSIONS.md).

## Movable Combat panels — current Preview

Live Combat has an **Arrange panels** mode with drag handles and arrow controls for the five cards below the full-width My Ship panel; hiding optional panels closes their slots, and an odd last card fills its row. Order is saved per Commander with separate replay preferences. The Combat Session activity chart moves with its summary; combat warnings remain full-width. [Instructions, screenshots and validation](COMBAT-LAYOUT.md).

## Combat ship presentation — current Preview

My Ship now uses an isolated hull illustration above status readings, with vertical SYS/ENG/WEP meters and heat on the right. Weapon & Utility Loadout has a blue hull schematic beside its fitted-module list. The current Federal Corvette has new transparent AI artwork based on the bundled Frontier reference; all 49 bundled hull illustrations have their own offline cut-out/schematic variants. This matches the reference's panel presentation while retaining actual hull identities and real readings. [Artwork, comparison and limitations](COMBAT-VISUALS.md). These features are promoted in stable v0.12.1.

## Spansh route files — current Preview

Navigation imports completed Neutron and Fleet Carrier routes directly from Spansh JSON or English CSV. The simple tracker offers an unsaved file preview, Save & track and Save for later. [Instructions and checks](NAVIGATION-IMPORT.md). Direct online calculation remains unavailable; all other combined Preview features are preserved.

## Guardian and Thargoid inventory — current Preview

Special-material tiles and details show clear owned counts instead of an ambiguous count/unknown-limit fraction. Journal-only materials appear in the appropriate alien rows with their recorded names and quantities. Grades, limits and space percentages remain unknown unless verified. [Usage and checks](MATERIAL-INVENTORY.md).

## Live Mining fixes — current Preview

Estimated values now normalize Frontier symbols and support dated historical, refreshed and manual prices. The collector panel now shows a clearly labelled timed estimate, including the Mk II controller. [Usage and acceptance](MINING-ESTIMATES.md). All combined Preview features remain included.

## Navigation — current Preview

Carrier and neutron/galaxy ordered plans, saved routes and history, confirmed/manual progress, sourced fuel budgets, configurable announcements and the optional navigation HUD are available. Automatic online routing is gated on a published Spansh routing contract. [Usage, JSON import/export, screenshots and manual acceptance](NAVIGATION.md). Source remains on `preview`; stable Master and the public updater use v0.12.1.

## Live operations — current Preview

Live Mining and Combat Operations now join the combined Preview. Existing Mining searches, Explorer, Exobiology, Powerplay and voice profiles are retained. The Preview starts at an actual 1080×960 outer window. [Install, data limits, test results and screenshots](operations-preview.md). Earlier acceptance sections below describe their dated builds.

## Repository structure

| Channel | Location | Purpose |
| --- | --- | --- |
| Master | Private `Domo1702/frameshift-command`, branch `master` | Approved stable source |
| Patch development | Same repository, branch `2.0.1` | Outstanding fixes and improvements, combined in one Preview application |
| Release history | Same repository, branch `2.0.0` | Historical development of the 2.0.0 release |
| Historical Preview | Same private repository, branch `preview` | Earlier shared Preview builds |
| Public source and releases | `Domo1702/frameshift-command` | Source, approved stable installers and production updater feed |

Keep patch work on `2.0.1` in reviewable commits. Local feature development on `2.1.0` includes [Tactical HUD Configuration Mode](tactical-hud/HUD-SETTINGS.md). Use the existing Preview identity for internal builds. The owner approves any promotion to Master and public distribution separately. [Historical Preview consolidation](preview-branch-consolidation.json)

## Install

Choose a versioned combined installer from the approved Preview artifacts. Close the existing Preview first. Launch **FrameShift Command Preview** and select the journal folder under **Settings → Journal Connection**. Navigation appears under Operations, between Combat Operations and Explorer. **Settings → Language & Voice** sets the interface and speech languages independently. **Voice library** provisions the verified Supertonic pack, including offline archive import. [Windows instructions](INSTALL-WINDOWS.md) · [Linux instructions](INSTALL-LINUX.md) · [Localization validation](localization/LOCALIZATION_DOCUMENTATION_INDEX.md)

This is one Preview application with one preview database/preferences/WebView directory, identified as `com.frameshift.command.preview`. Its default data is under `%APPDATA%\com.frameshift.command.preview` and `%LOCALAPPDATA%\com.frameshift.command.preview`. It remains separate from the stable installed app for testing and has production update installation disabled. Journals are read without modification. The installer is unsigned; Windows may request confirmation.

The old standalone Explorer and Powerplay installers are superseded. They are not required for this build. Their separate data folders are left intact; notes and preferences in those earlier preview installations are not automatically combined. Reconnect the journal folder in the shared Preview to import its own observations. Uninstall old preview applications only after retaining any notes you still need; keep the stable FrameShift Command installation.

## Included together

- Explorer overview, plotted/imported routes, system/body analysis, exobiology species/sampling and the pop-out surface tracker.
- Shared HGE, Mining, Exobiology and Powerplay notifications, persistent Recent Discoveries, app/game/Both/off delivery and 3/5/10-second preferences. App-only is the safe default. Experimental game delivery requires explicit selection and live-game acceptance.
- Powerplay My Power, Systems, Targets and Strategy; journal pledge/rank/merits, local intelligence, saved notes and bounded support-network investigations.
- Both modules use the same selected Commander and journal watcher while retaining separate workspace preferences and replay scopes.

Powerplay now has an optional, separately consented EliteHub Vault Intelligence view for verified public GraphQL reports. Provider coverage may be incomplete, controllers can be null, and no vulnerability field or full cascade forecast is fabricated. The older Systems/Targets/Strategy views retain journal-only evidence. Discovery values are estimates; missing data and unknown first-discovery conditions remain explicit. Detailed module reference reports remain available in `powerplay-sources.md`, `explorer-operations.md` and `explorer-game-overlays.md`.

## Build and validation

Use `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-preview.ps1` or `npm run desktop:preview`. Existing feature-specific build entry points forward to the same shared builder; they no longer create separate feature applications. To build both the Windows and Linux installers for testers from one machine, or through GitHub Actions, see [Building Preview installers for testers](PREVIEW-BUILDER.md).

The canonical configuration is `src-tauri/tauri.preview.conf.json`. Historical feature configurations and acceptance reports describe earlier builds and do not define the current channel. [Combined acceptance and build receipt](preview-integration-verification.json).

## Return to stable

Close Preview and launch the existing production **FrameShift Command** shortcut. No stable reinstall or database rollback is needed. To remove the test app, uninstall **FrameShift Command Preview** only. Preview builds do not change Master or the public feed. The user separately authorised stable 0.10.0 promotion on 25 October 2026; see RELEASE-0.10.0.md.


## Combined acceptance

Passed: TypeScript, 406 frontend tests, 74 Rust tests, all 110 browser regressions and 32 focused browser checks after the notification lifecycle fix. Native Powerplay/shared-profile acceptance recorded 56 measurements; Explorer acceptance passed 11 workflows including routes, both tracker windows, replay isolation and restart. Test notifications passed top/bottom placement, approximately three-second expiry, click-through/topmost/no-activate styles and responsive IPC while displayed.

Actual game foreground triggering remains a user-acceptance check: Windows would not grant the automated synthetic game target foreground focus on this host. This is not reported as a passed live-game test. In Explorer preferences, choose **Over the game**, set the desired top/bottom position and use **Test game notification · 3 seconds**, then verify a fresh discovery with Elite Dangerous active in borderless/windowed mode. Value estimates remain backed by the existing species/body reference tests; automatic native discovery-value delivery was not revalidated in a foreground game here.

Screenshots from the combined executable: [Explorer](screenshots/preview/explorer-overview-1200x960.png), [Exobiology](screenshots/preview/explorer-exobiology-1200x960.png), [Powerplay](screenshots/preview/powerplay-my-power-1200x960.png), [tracker](screenshots/preview/exobiology-tracker.png), [test notification](screenshots/preview/notification-test-top-centre.png). Every screenshot uses synthetic QA data.

## Material collection notice

Preview.5 adds a dashboard notice for fresh engineering material pickups: material name, quantity collected, owned/capacity, and percentage of space remaining **for each material**. It shows up to three recent materials, warns at 10% remaining, and marks full storage. Each row expires 30 seconds after its last pickup; dismiss manually or jump to clear it. History import, replay, reconnect and Commander changes do not replay collection alerts. An initial Materials inventory snapshot is required for a reliable total; unsupported capacities remain unknown. This is dashboard feedback, not a game overlay.

See [collection validation](material-collection-verification.json) for this incremental build; the combined acceptance report above records the previous baseline.

## Explorer Exobiology Intelligence

Preview.6 enhances the existing Explorer Overview with Current System, the selected route, a Known/Predicted/Confirmed body list, in-place Body Analysis and an in-app Recommended Next Stop. Wide windows use a table; compact windows use readable cards and internal scrolling. Existing route import/export, journal history, body details and sampling trackers remain available. Powerplay and the material pickup notice remain in this same Preview.

Environmental predictions now use an independently implemented, documented subset of 21 DSN species conditions, replacing the older personal-analogue model. Unsupported species, missing environmental inputs, first footfall and bonus eligibility remain unknown/unverified. Estimates separate base values, completed sampling, remaining candidate values and a conditional first-logged bonus scenario. Only recorded journal sales are confirmed earnings.

Canonn system reports are optional and off until explicitly enabled in Exobiology settings. Lookups send only the current system name/address, cache for six hours, respect rate-limit backoff and retain available stale data on errors. EDSM is not represented as a species provider. New yellow/red opportunity notices use the existing three-second app/game delivery settings and queue alongside existing notices.

Validation and testing instructions: [implementation and source audit](exobiology-intelligence.md), [native acceptance/build receipt](exobiology-intelligence-native-verification.json). The prior combined and material acceptance reports remain historical baselines. The Preview.6 acceptance left production 0.9.1 unchanged. The user subsequently authorised its combined features for stable 0.10.0; see RELEASE-0.10.0.md.

## v0.10.1 Preview 1 — Powerplay Intelligence

The new Powerplay Intelligence view adds anonymous read-only EliteHub queries, optional secure keys, source conflicts, cached/offline reports, current-system enrichment and three-second journal-based app notices. Explorer and Exobiology remain in the same Preview. [Version-specific implementation/provider report and test instructions](powerplay-intelligence-0.10.1-preview.md). Master and public stable remain v0.10.0.


## v0.10.1 Preview 2 — Unified Notifications

All four discovery categories now share one manager, fair queue, card, persistent per-Commander history, settings and routing. Game delivery reuses the native click-through window as a presentation adapter; it no longer runs a separate Explorer detector/queue. Defaults are app-only, three seconds, all categories enabled and sound off. Old module delivery controls are retired without deleting existing preferences.

[Architecture, limitations and game testing](unified-notifications.md) · [Build and validation receipt](unified-notifications-verification.json) · [Primary popup](screenshots/unified-notifications/popup-1080x960.png) · [Actual animation recording](screenshots/unified-notifications/popup-animation.webm).

Game overlay implementation is available for private testing. Synthetic Windows evidence validates native styles and some timing/foreground behavior; the full foreground automation run is not accepted because the active desktop repeatedly changed focus. Actual Elite Dangerous windowed/borderless, exclusive fullscreen and physical multi-monitor/DPI tests remain manual. Do not interpret this private delivery as gameplay certification. Master/public stable remain v0.10.0.


## v0.10.1 Preview 3 — Detailed discovery cards

Restores detailed coloured dashboard notification cards with descriptions, locations, sources and supported base-value estimates. Exobiology uses green in app/game popups and history. HGE and mining retain amber/red opportunity colours. Powerplay merit updates no longer produce notices; merit tracking, rank changes and significant system-change alerts remain available. Older merit notices are hidden from Dashboard history without deleting the archive.

This installer upgrades the same isolated Preview application. The game overlay remains experimental with the Preview 2 manual acceptance limitations. Production master and the public v0.10.0 updater feed remain unchanged. See [build receipt](notification-card-refresh-verification.json).


## v0.10.1 Preview 4 — Current-system discoveries

Explorer route-update and destination-reached notices are retired, including for older saved preferences. Findings, biological signals, sampling and supported potential-world alerts remain enabled. Route import, plotting and progress tracking are unchanged.

Dashboard Recent Discoveries shows every retained notice from the selected Commander's current system visit in compact cards inside a keyboard-scrollable area. There is no three-card cap or View All access to earlier systems. Jumping clears the displayed list; returning does not revive earlier-visit notices. Same-visit restart retains its notices, and legacy notices without visit ownership stay hidden. Clear History clears the current visit only. The persistent archive and deduplication protection remain intact.

This remains the same isolated private Preview with green Exobiology and silent merit updates. See [Preview 4 receipt](current-system-discoveries-verification.json). Master and the public updater feed remain unchanged.

## Mining notices grouped by body — promoted in stable 0.10.1

New mining discoveries now share one notification per parent body in the current visit, combining its rings and commodities. Resource rows retain hotspot counts, pristine/unknown reserve status and journal/community evidence. Later findings, corrected counts and journal upgrades replace that body's snapshot in place, including a currently visible popup, without extending its timer or queuing another popup. Other bodies remain separate. The compact dashboard lists every grouped resource; transient app/game cards show up to four resource rows with a remaining-count summary.

This change is not included in the already-published Preview 4 installer. The user authorised its inclusion with all pending notification and Powerplay refinements in stable 0.10.1 on 26 October 2026. Earlier ungrouped archive entries are left intact; they disappear from the dashboard on the next system transition as before. Existing preview identity and production isolation remain unchanged.

Validation: TypeScript, 464 frontend tests and 17 notification/history browser checks passed, including multi-ring journal ingestion, silent updates, reload persistence and narrow-window overflow checks. Packaged stable app-only delivery and grouped mining updates passed in the 0.10.1 release checks. Actual-game overlay acceptance remains manual. [Synthetic grouped-card example](screenshots/mining-body-notifications/grouped-cards-1080.png).

## Stable 0.10.1 promotion

All pending shared Preview changes are approved for stable 0.10.1. Private master and preview contain the release source; the public repository contains only stable downloads/updater assets. At stable 0.10.1 publication, the isolated Preview installer was Preview 4 and predated body-grouped mining notices. See [stable report](RELEASE-0.10.1.md).

## 0.10.2 Preview 1 — pledged-power portraits

My Power now shows the selected Commander's pledged leader rather than a generic flag. All twelve current powers have their own bundled image; historical/Legacy Hudson is a separate thirteenth portrait. Switching Commander or changing pledge changes the picture. System controllers and search filters do not change personal pledge artwork. Unknown/unpledged powers and failed image loads use a neutral fallback. Images work locally without an Inara account or network requests. Source/ownership details are in public/powers/NOTICES.md and data/powerplay-media.json.

The combined local installer includes all stable 0.10.1 functionality and uses the same com.frameshift.command.preview identity/data, with production update installation disabled. Close Preview and install over the existing Preview to test. This build has not been published to either GitHub releases repository; master and public stable remain 0.10.1.

Passed: TypeScript, 468 frontend tests, 20 focused Powerplay browser checks, Windows build and native loading of all 13 portraits. Native Commander switching, no-pledge fallback, restart, read-only synthetic journals and 1080×960 / narrow-window checks passed. [Build receipt](powerplay-portraits-verification.json) · [Native receipt](powerplay-portraits-native-verification.json) · [Native screenshot](screenshots/powerplay-portraits/native-1080x960.png).

## 0.10.2 Preview 2 — three dashboard discovery panels

The approved design replaces the mixed Recent Discoveries list with three compact Mining, HGE and Exobiology panels below AI. Each has its own count, scrolling list, category-only clear action and link to its full module. Mining retains one record per body with all rings/resources; HGE retains predicted/confirmed evidence; Exobiology stays green and preserves estimates and bonus qualifications. Read/dismiss and event-specific navigation remain. Clearing one category does not clear the other categories or earlier archived visits; duplicate protection remains.

Only the current Commander's current visit is shown. Jumping clears the visible rows; returning does not revive old visits. Powerplay significant events retain their popup and persistent archive behavior but do not add a fourth dashboard panel. The old category selector/global clear are replaced by the three panel controls. At the 1080×960 outer-window target they appear side by side; below 810px of available content width they stack with independent bounded scrolling. Existing dashboard customization and other feature layouts are unchanged.

This is the same combined Preview, including pledged-power portraits. Close Preview and install the local 0.10.2-preview.2 installer over it. No release was published and master/public stable remain v0.10.1.

Passed: TypeScript, 469 frontend tests, 19 notification/history browser checks and two final layout rechecks. Packaged Windows journal ingestion, grouped mining updates, three-panel categorization, jumping, replay/reconnect and restart passed at 1080×960 outer / 1064×921 client. Actual-game overlay acceptance remains manual. [Build receipt](discovery-panels-verification.json) · [Native receipt](discovery-panels-native-verification.json) · [Actual Windows view](screenshots/discovery-panels/native-1080x960.png).

## 0.10.2 Preview 3 — faster Exobiology discoveries

Live Exobiology findings appear in their dashboard panel as soon as received, including while their popup waits behind another alert. The green styling, current-Commander/current-visit filters, deduplication, source/value qualifiers and replay isolation remain. HGE and Mining retain their existing post-popup dashboard timing; all popups retain the shared fair queue and configured three-second default duration.

The journal watcher now reads only changed journal files during normal play instead of reopening the complete archive on every companion/status update. It collects every path in a write burst, reads in journal order and retains newline/rotation safeguards, initial historical import and full error/30-second recovery scans. Write coalescing is reduced from 80 to 20 ms. Journal files remain read-only.

Passed: TypeScript, 469 frontend tests, 83 Rust tests, 20 browser checks, combined Windows build and packaged journal/persistence acceptance. Journal append to Exobiology popup and dashboard: 247 ms (synthetic local fixture). This is a synthetic local measurement; live-game timing depends on Elite writing the event and host load. Actual-game foreground overlay acceptance remains manual. [Build receipt](exobiology-latency-verification.json) · [Native acceptance](exobiology-latency-native-verification.json).

Close Preview and install the local 0.10.2-preview.3 installer over the existing Preview. The identity/data directory remains com.frameshift.command.preview; production updates remain disabled. Master/public stable are unchanged at v0.10.1.

## 0.10.2 Preview 4 — collected exploration value strip

Explorer Overview and Exobiology now show Estimated Cartographics (cyan) and Estimated Exobiology (green) above their content. These are selected-Commander base estimates across all recorded systems, independent of the selected body/system. Scanned/mapped bodies and completed analyses have counts; partial samples and predicted organisms do not add collected Exobiology credits. Unsupported values are identified, including an Unknown total when no collected entries can be valued. Replay is labelled separately.

The strip reuses the existing earnings projection: scans/analyses since the most recent recorded sale of each data type or loss. An organic sale clears only the Exobiology estimate; Cartographic sales clear only Cartographics. Partial sales or missing journals can make these conservative estimates incomplete. Discovery, first-footfall and other bonuses remain excluded, and journal sale proceeds remain separate confirmed earnings. Expand the strip's estimate note for this basis.

Passed: TypeScript, 470 frontend tests, 21 Explorer browser checks, combined Windows build and 13 packaged workflows, including a live 19,010,800 Cr completed analysis, sale and restart. All four Explorer views passed eight native window sizes. Commander/replay isolation, live updates, unknown values and compact layouts passed browser checks. [Build receipt](explorer-earnings-verification.json) · [Native acceptance](explorer-earnings-native-verification.json) · [Windows screenshot](screenshots/explorer-earnings/native-1080x960.png).

Close Preview and install 0.10.2-preview.4 over the existing Preview, retaining the same isolated identity/data. All combined features remain; Master/public stable remain 0.10.1 and no release/feed was changed.

## 0.10.2 Preview 5 — approved simple Explorer overview

Overview now opens the approved stacked Current System, Route and Exobiology Findings panels, with a compact Cartographic/Exobiology collected-credit strip. The body list favours journal-recorded biological targets, falling back to all bodies before any biological observations. It retains real survey status, arrival distance and supported Cartographic base estimates. Route rows show consecutive leg distances, the next stop, recorded survey values and copy controls; unscanned values stay Unknown. The next 50 upcoming stops are shown here; the full paginated route remains in Active Route.

Exobiology rows retain confirmed species, labelled environmental candidates, consented community sightings, signals-only states, sample progress and supported species base estimates. Predicted presence is not a discovery or collected earnings. Each panel scrolls independently. Body rows open existing details, route names open the full planner at that waypoint, and Exobiology rows or Detailed analysis open the original intelligence view. Back to simple overview returns to the compact layout. The expanded view's filters, recommendation, sources and ledger remain, as do sampling/tracker workflows. Expanded/simple choice persists per Commander/replay workspace.

The large overview banner and duplicate Commander strip are compacted; existing app navigation, profile/source chrome and History/Settings actions remain. The primary 1080×960 outer / 1064×921 client window keeps all three panels visible. Narrow windows preserve essential columns and allow page scrolling; larger portrait windows cap the overview height. Dynamic row counts, real values and existing chrome account for differences from the illustrative mock-up. [Approved mock-up](screenshots/explorer-simple/approved-mockup-1080x960.png) · [Actual Windows view](screenshots/explorer-simple/native-1080x960.png).

Passed: TypeScript, 473 frontend tests, 24 Explorer browser checks, combined Windows build and 13 packaged Explorer workflows. Eight native overview sizes passed three-panel and horizontal-overflow checks; the primary window also passed vertical fit. Browser checks include independent scrolling, clipboard/actions, unknown/live-system transitions, detail navigation/persistence, provider consent/errors, earnings, Commander/replay isolation and resize errors. Existing native sale/restart and tracker checks passed. [Build receipt](explorer-simple-verification.json) · [Native acceptance](explorer-simple-native-verification.json).

Close Preview and install 0.10.2-preview.5 over the existing Preview. The combined app retains faster discovery reads, three dashboard discovery panels, portraits, Explorer/Exobiology and Powerplay under the same isolated identity. No master merge, public release or production feed change.

## 0.10.2 Preview 6 — simple-only Overview and scan values

The advanced Overview is removed, including its component/styles and toggle. Old saved advanced-view preferences are ignored. Overview always shows the three compact panels; Exobiology rows open the existing sampling tab directly, selecting a journal specimen where available. Full route planning, body details, history and trackers remain. Provider consent, refresh/error/cache status and cache clearing are in Explorer settings. Historical sections above describe earlier builds; advanced filters/recommendations/targets are no longer part of the UI.

Valid basic planet scans can now be valued without optional TerraformState. Missing terraformability uses a labelled base lower bound, with no assumed uplift. Scanned asteroid belt clusters show zero payout and are excluded from collected-credit unknown counts. Overview cells distinguish Scan needed, No scan credit and Unvalued, with reasons available on hover. Genus-only rows show a labelled reward range derived from known reference species when available; this does not identify a species, guarantee presence or add collected credits. Predicted/identified species retain their supported base values.

OD Explorer exposes separate FSS, mapped and organic values/ranges. FrameShift retains its own calculation and factual reference tables; no OD source or algorithms are incorporated. Frontier's journal schema explicitly permits basic Scan records without TerraformState. [Source/validation receipt](explorer-values-verification.json).

Passed: TypeScript, 474 frontend tests, 24 browser checks, combined Windows build and 15 native workflows. Packaged tests confirmed a signals-only body changes from Scan needed to a numeric estimate on a basic Scan without TerraformState, a neon icy body gains a labelled Bacterium Acies candidate, potential biology does not increase collected credits, and a legacy advanced preference cannot restore that UI after restart. Eight native overview sizes, sales/restart, trackers and replay isolation passed. [Native receipt](explorer-values-native-verification.json) · [Actual Overview](screenshots/explorer-values/native-overview-1080x960.png) · [Genus reference range](screenshots/explorer-values/genus-range-browser.png).

Close Preview and install 0.10.2-preview.6 over the existing Preview. It keeps the same isolated data identity and all combined features. Master/public stable remain unchanged, with no public release or feed update.

## 0.10.2 Preview 7 — Exobiology base / first-bonus scenario

Estimated Exobiology now shows Base and With first bonus* side by side, using the same collected-analysis pool in simple Overview and Exobiology. The second amount includes base plus a potential additional 4× first-logged bonus (5× total). For a 19,010,800 Cr completed analysis this is 95,054,000 Cr total, including a 76,043,200 Cr additional bonus. The hover detail shows the additional amount; the expanded estimate note explains the assumption.

The starred figure is a conditional scenario assuming every included analysis qualifies. It does not infer entitlement from first footfall and is not confirmed earnings. Predicted species, genus ranges and partial samples are excluded. All-unknown data keeps both values and the bonus tooltip unknown. Sale/loss cutoffs clear both estimates together; known-subtotal/missing-journal/partial-sale limitations remain, and other bonuses are excluded.

Passed: 474 frontend tests, ten focused browser checks plus three final earnings/tooltip rechecks, final Windows build and 16 native workflows at the primary window. Eight native sizes passed before the final tooltip-only correction; final packaged checks reconfirmed the primary size, both figures, clearing on sale, restart, read-only journals and the other Explorer workflows. [Build/source receipt](explorer-bonus-verification.json) · [Final native acceptance](explorer-bonus-native-verification.json) · [Earlier layout matrix](explorer-bonus-native-layouts-verification.json) · [Windows screenshot](screenshots/explorer-bonus/native-exobiology-1080x960.png).

Close Preview and install 0.10.2-preview.7 over the existing combined Preview. It preserves the simple-only Overview and all combined features/data under the same isolated identity. Master/public stable and production feed remain unchanged.

## 0.10.2 Preview 8 — observed Exobiology Findings

Exobiology Findings now requires body-specific evidence: a positive biological signal count, recorded biological genus or species, or a separately labelled community sighting/report. Environmental suitability alone no longer adds a body to this list. Missing counts remain unknown; an explicit zero survey removes unverified environmental findings. Personal species records and sourced community sightings remain available. The broader model remains available to the existing separately labelled potential-world notifications.

Each body appears once with its recorded signal count and grouped species possibilities. One recorded signal with two possible species is shown as **1 signal · 2 possibilities**, preserving candidate evidence, sample progress, per-species base values and sampling navigation. These alternatives are not extra signals or collected credits. The supported prediction rules remain a conservative subset and can differ from OD Explorer; this update does not add speculative species rules.

Passed: TypeScript, 478 frontend tests, 26 focused browser checks, combined Windows build and 17 native workflows. Eight native window sizes passed layout checks. Live synthetic journals verify environmental-only bodies stay out of Findings, a positive signal adds grouped alternatives, a zero survey removes the unverified body, and collected credits remain unchanged. Sampling/trackers, sale totals, restart, replay isolation and read-only journal handling passed. A separate read-only check of saved Preview observations verified the reported body-list correction without copying personal records into tracked QA fixtures or screenshots.

[Build/source receipt](exo-signal-evidence-verification.json) · [Native acceptance](exo-signal-evidence-native-verification.json) · [Grouped alternatives](screenshots/exo-signal-evidence/grouped-alternatives-browser.png) · [Windows Overview](screenshots/exo-signal-evidence/native-overview-1080x960.png).

Close Preview and install 0.10.2-preview.8 over the existing combined Preview. The same isolated identity retains all combined features and Preview data. Master, public releases, production data and updater feed remain unchanged.

## 0.10.2 Preview 9 — live-state memory and white-screen recovery

A local WebView2 crash dump identified a renderer out-of-memory exit (0xe0000008). Live state previously resent the entire accumulated history, including a duplicate full snapshot for surface tracking. The transport now sends revisioned field changes to the main window and retains unchanged history objects in the frontend. Missing/out-of-order updates trigger a fresh snapshot. Initial connection, explicit refresh and renderer recovery still read the complete state; no saved journal or exploration records are pruned. Surface tracking uses a separate compact payload containing current navigation and organic sample data.

Windows renderer exits schedule a reload after the process-failure callback returns, without resetting the journal watcher or database. Recovery is limited to three attempts per window in ten minutes; repeated failures require closing/reopening the app. A bounded technical recovery log is stored in the application's logs directory. It contains no Commander or journal contents. Sustained low system memory can still cause crashes; this does not claim to eliminate every possible renderer failure.

Validation includes 483 frontend tests, 91 Rust tests (one existing live-provider test ignored), 26 Explorer browser regressions and a large-history browser stress test. The latter keeps at least 24,000 history records shared through 200 live deltas, sends under 50 KB total and recovers a missed frame; retained heap growth after garbage collection stays below 64 MB. Native validation covers the eight-size layout matrix, live updates, trackers, sales, restart and replay, plus a forced isolated renderer exit. EdgeDriver retains a crashed-tab flag, so recovery is observed through a fresh CDP connection without navigating or reloading the page. [Acceptance receipt](renderer-recovery-verification.json) · [Native workflows](renderer-recovery-native-verification.json).

Use `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-generated.ps1` to inspect generated cleanup targets, then add `-Apply` to remove them. `-IncludeBuildCache` also removes regenerable Rust build output. Source, bundled assets, tracked QA evidence, dependencies, catalog tooling, signing keys and the current combined Preview installer/executable are preserved. Installed app data and real journals lie outside the cleanup scope. `-KeepDiagnostics` retains the current recovery investigation directory. Browser QA can use `scripts/qa-screenshot-output.cjs` to keep automated captures outside committed reference images.

Close Preview and install 0.10.2-preview.9 over the existing combined Preview. Master, public releases and the production updater feed remain unchanged.

Local repair acceptance: Preview 9 was installed in place with the same isolated identity, and its running WebView version was confirmed. A read-only database check retained the existing history and observed continued live journal updates. The final installed-window screenshot was obscured by the foreground game; no further focus/input changes were made. Both generated cleanup passes completed without errors, removing 36,170,444,215 bytes (33.69 GiB), including obsolete profiles/probes/installers and the regenerable Rust build cache. Current Preview executable/installer, source, bundled assets, tracked QA evidence, dependencies/catalog tools and signing keys were preserved. Installed profile/database/WebView data and real journals were outside cleanup scope.

## 0.10.2 Preview 10 — broader Exobiology conditions and survey ranges

The simple Overview now shows FSS, DSS and Identified evidence stages with a possible body base value range. The shared independently implemented rule table covers 89 species across 15 genera, up from 21 species. It adds documented water/sulphur atmospheres, volcanism conditions and a restricted governing-star case. DSS genus and personal species observations narrow the alternatives; one signal never becomes multiple collected organisms. Missing counts stay unknown. The collected base/conditional first-bonus strip is unchanged.

The reported high-gravity CO2 HMC regression shows one signal with two FSS possibilities and a 1–19.01 M Cr range, narrowing to Bacterium and 1 M Cr after DSS. A read-only check of the saved observations confirmed this behavior and kept unobserved neighbouring bodies out of Findings. Incomplete/reference ranges are starred. Regional exclusions, organism colours and nebula-distance rules remain unsupported, so exact OD Explorer parity is not claimed. [Conditions, sources and limitations](exobiology-consistency.md).

Passed: final TypeScript/combined Windows build, 500 frontend tests, 92 desktop Rust tests (one existing live-provider test ignored), 28 browser checks and 19 packaged native workflows. Native checks cover eight window sizes, live FSS→DSS narrowing, unchanged collected totals, trackers, sales, restart, replay and forced renderer recovery. The first forced-crash observer attached during teardown and timed out; the host logged a successful reload. The final observer reconnects without issuing reload/navigation and verified the recovered app and replay scope. [Build and QA receipt](exobiology-consistency-verification.json) · [Native acceptance](exobiology-consistency-native-verification.json) · [FSS range](screenshots/exobiology-consistency/fss-range-browser.png) · [DSS narrowing in Windows](screenshots/exobiology-consistency/native-dss-range-1080x960.png).

Close Preview and install **0.10.2-preview.10** over the existing combined Preview. The installer is built locally and has not been installed automatically. It retains the same isolated Preview identity, data and combined features. Master, public releases, production data and updater feed remain unchanged.

## 0.10.2 Preview 11 — contextual species filtering

Exobiology predictions now use a shared 89-species context table with regional restrictions, pressure/gravity bounds, eligible star/material variants and selected verified composition/volcanism conditions. Galactic regions are calculated offline from recorded system coordinates using a bundled MIT-licensed raster. Known incompatible context excludes a prediction; missing context is labelled tentative and makes its body range incomplete. Identified personal species remain authoritative. The simple Overview, grouped signal count and collected-credit strip are preserved.

The reported rocky moon comparison now produces six alternatives for three signals: Aleoida Arcus, Bacterium Aurasus, Concha Labiata, Osseus Cornibus, Stratum Paleas and Tussock Albata. The six incompatible regional candidates are removed. Cornibus is explicitly tentative outside its published temperature band: the installed OD prediction API retains it there, but FrameShift requires its remaining context to be verified and does not assert a new temperature limit. This is a compatibility possibility, not a confirmed organism. A DSS genus list narrows the same body further.

Passed: TypeScript/combined Windows build, 508 frontend tests, 92 desktop Rust tests (one existing live-provider test ignored), 29 focused browser checks and 20 packaged native workflows. Windows checks cover eight sizes, live regional/DSS changes, unchanged collected credits, trackers, sales, restart, replay and forced renderer recovery. The test driver was updated to match WebView2 156; an older neon synthetic fixture was corrected after the new gravity limits correctly rejected it. A read-only check reproduced the six candidates from the saved planet observations without exporting personal records.

[Conditions, comparison method and limitations](exobiology-context.md) · [Build/QA receipt](exobiology-context-verification.json) · [Native acceptance](exobiology-context-native-verification.json) · [Six candidates in Windows](screenshots/exobiology-context/native-six-candidates-1080x960.png).

Close Preview and install **0.10.2-preview.11** over the existing combined Preview. It has not been installed automatically. It preserves the same isolated Preview identity and data. Complete OD custom-rule/colour/nebula parity is not claimed; geographic boundaries are approximate. Master, public releases, production data and updater feed remain unchanged.


## Balanced Explorer overview — Preview 12

The approved Option 1 places Current System and Route side by side above a larger, full-width Exobiology Findings panel. Body headers group compact, readable species rows and can be collapsed with mouse or keyboard. Unknown conditions, alternatives, sample counts and actual base values remain explicit; the contextual prediction model is unchanged. Narrow windows stack the top cards and retain accessible scrolling.

See [layout, installation and limitations](exobiology-balanced.md), [validation receipt](exobiology-balanced-verification.json) and [native Windows acceptance](exobiology-balanced-native-verification.json). The combined build remains isolated from stable and has not been installed automatically. Master, public downloads and the production updater remain unchanged.


## Current-system Exobiology notice — Preview 13

The dashboard Exobiology square shows a single green possibility notice for the current visit, then clears on jumping. Detailed species, samples and values remain in Explorer. Cartographic-only observations do not create the notice. All popup sizes are reduced, with existing durations, delivery and placement preferences preserved.

See [behavior and installation](exobiology-system-notice.md), [build/QA receipt](exobiology-system-notice-verification.json) and [native notification acceptance](exobiology-system-notice-native-verification.json). This remains the single combined Preview, isolated from stable and not installed automatically. Master, public downloads and the production updater are unchanged.


## Scan speed and prior discovery — Preview 14

Live saves encode each Commander once, and unchanged companion checks avoid copying the complete state. The existing durable database format and transaction behavior are retained. Route planet targets and body rows now show journal-backed prior-discovery markers: eye for previously discovered, green sparkles for undiscovered at scan time, and question mark for unknown. Personal scan status stays separate from prior discovery, and an unknown target cannot inherit another planet's scanned status.

See [behavior, benchmarks and installation](explorer-scan-speed.md), [build/test receipt](explorer-scan-speed-verification.json) and [native acceptance](explorer-scan-speed-native-verification.json). This remains the same combined Preview and has not been installed automatically. Master, public downloads, production data and the updater are unchanged.

## v0.10.3 source promotion

The user authorised the route-marker and horizontal-numbering fix for both private branches and public stable distribution. Master and Preview source include the fix. The route correction was released in stable v0.10.3 and is retained in the combined Preview. System waypoints show arrival-star discovery evidence only, or unknown without a recorded flag. Planet-target markers retain their own evidence.

## Rocky-ice argon species correction — Preview 0.10.4.1

The observed 0.27176 G comparison now resolves Bacterium Vesicula, Fungoida Bullarum, Osseus Pumice and Tussock Capillum, totalling 14,885,300 Cr base. The obsolete rounded 0.27 G limits no longer override the existing precise 0.2755 G context limits for the three affected species; Capillum now includes rocky-ice bodies. Both engines read the same corrected rules.

One supported candidate for a DSS-observed genus is labelled Species inferred; multiple candidates remain possibilities, missing context remains tentative, and actual journal species observations remain Identified. Predictions do not become collected credits. [Investigation and validation](exobiology-argon-correction.md).

## v0.10.4 promotion

The user authorised publication of the rocky-ice argon species correction to Master, Preview and public stable distribution. Preview 0.10.6-preview.1 remains the separately packaged test build; stable v0.10.4 contains the same correction. See [release report](RELEASE-0.10.4.md).

## HMC Caputus correction — Preview 0.10.5.1

Includes Tussock Caputus on high-metal-content bodies. The reported 182 K DSS case now resolves three named species instead of leaving Tussock unknown. See [comparison and validation](exobiology-caputus-correction.md). Stable/public remains v0.10.4.

## All-species matching audit — Preview 0.10.5.2

Replaces the older summary-rule gate with shared audited matching across all 91 catalogued species. See [audit, coverage and limitations](exobiology-od-audit.md). The bounded OD API comparison covers 10,609 calls; automatic inference is withheld for two documented API anomalies. Stable/public remains v0.10.4.

## v0.10.5 promotion

The user authorised promotion of the combined matching audit and Caputus correction to Master and public stable distribution. Preview 0.10.5-preview.2 was the packaged test build for that promotion. Stable v0.10.5 contains the audited model. [Release report](RELEASE-0.10.5.md).

## Explorer overview cleanup — Preview 0.10.6.1

Tidy Current System body/type/signal columns and readable prior-discovery labels in the Route overview. Planet routes lead with the body name; system stops identify arrival-star evidence. See [layout and validation](explorer-overview-tidy.md). Stable/public remains v0.10.5.

## v0.10.6 promotion

The user authorised the overview cleanup for Master, Preview and public stable distribution. Preview 0.10.6-preview.1 was its packaged test build; stable v0.10.6 includes the same layout and discovery labels. [Release report](RELEASE-0.10.6.md).

## Required Exobiology conditions — Preview 0.10.7.1

Automatic species prediction now requires every applicable recorded condition to pass. Missing nebula distance, star context, region, composition, materials or numeric limits withholds a species instead of adding a tentative name. Personal identifications, DSS genus-only findings and community reports are preserved. See [condition audit and limits](exobiology-required-context.md) and [acceptance](exobiology-required-context-verification.json). Stable Master/public remains v0.10.6.

## Workspace polish — Preview 0.10.7.2

System Search Outfitting and Missions share the current console style. All material tiles use consistent square geometry and individual grade labels; Guardian/Thargoid materials have separate rows and filters. Commodities adds a Rare goods selector and 142 bundled rare identities, using the existing consented market searches. This combined build retains the Exobiology strict-condition fix. [Details, screenshots and limits](workspace-polish.md), [acceptance](workspace-polish-verification.json). Stable Master/public remains v0.10.6.

## v0.10.7 promotion

The user authorised the combined strict Exobiology requirements and workspace polish for Master, Preview and public stable distribution. Preview 0.10.7-preview.2 was the combined test package; stable v0.10.7 includes these features. Historical Preview receipts retain their original build identifiers and production-state statements. [Stable release report](RELEASE-0.10.7.md).

## Route community coverage — Preview 0.10.8.1

Explorer Overview and Active Route use silver-grey names for systems known to EDSM and soft copper-red names for no returned record, with subtle matching tints. Pending, disabled, failed and replay checks remain neutral. Journal discovery icons stay separate. Background batches respect provider consent, six-hour caches and replay isolation; Copy and route navigation are retained. No record does not prove an untouched system. [Implementation and screenshots](explorer-route-knowledge.md), [build/test receipt](route-knowledge-verification.json). Stable Master/public remains v0.10.7.

## v0.10.8 promotion

The user authorised the EDSM route coverage update for Master, Preview and public stable distribution. Preview 0.10.8-preview.1 was the combined test package. Stable v0.10.8 includes the same route colours, consent/caching behaviour and journal markers. Historical Preview receipts retain their original channel statements. [Stable release report](RELEASE-0.10.8.md).

## Compact sample cards — Preview 0.10.9.1

Actual collection cards show species/variant, sample progress, base estimate and conditional five-times first-logged total, using compact green styling and the shared game-overlay placement/opacity/duration controls. A separate switch and sample test are in Notifications. Duplicate sample-opportunity popups are removed and fresh collection feedback takes priority; older discoveries remain in history. Packaged synthetic latency improved from 6,024 ms to 106–110 ms in the recorded workload. This is not a gameplay latency guarantee. [Details and acceptance](sample-collection-notifications.md).

## v0.10.9 promotion

The user authorised the compact sample-card and latency update for Master, Preview and public stable distribution. The combined Preview 0.10.9-preview.1 was validated first. Historical Preview receipts retain their original channel identifiers. [Stable release report](RELEASE-0.10.9.md).

## Species-only scan overlays — v0.10.10

FSS/DSS Exobiology game cards show only a short body designation and supported species names, using the same matching as Explorer. Unknown species stay explicit. Journal/source/diagnostic footers are removed from game cards, while full details remain in the app. Duration choices are 3, 5 and 10 seconds, with old 8-second preferences migrated to 10. Duplicate FSS/DSS findings are collapsed without suppressing DSS refinements. The user authorised promotion to Master and both distribution repositories. [Release report](RELEASE-0.10.10.md).

## Phase 12 — offline voice announcements

Preview 0.11.0-preview.1 adds opt-in Windows SAPI speech under Settings → Voice Announcements, with four profiles, explicit audio-output selection, volume/rate controls and a bounded native queue. Accepted unified events are the only discovery source. Minimised journal-to-speech delivery, GoXLR output selection, cancellation, missing-voice/device behavior, priority interruption and quiet restarts passed native acceptance. This PC exposes Hazel and Zira (female); male-preferred profiles visibly fall back. Master/public remains v0.10.10. No release or production updater changes were made.

[Configuration and limitations](voice-announcements.md) · [Implementation report](PHASE-12-VOICE-REPORT.md) · [Build/test receipt](voice-announcements-verification.json).

## Local AI Voice Library — 0.11.0-preview.2

Extends the existing announcement coordinator with 28 Kokoro English voices, searchable metadata, editable samples and independent category choices. The pinned native CPU runtime/model pack installs only on request, verifies both archive and extracted-file SHA-256 hashes, and supports cancellation, trusted original-archive imports, owned-folder removal and configurable storage. Windows preferences and audio routing remain intact; the optional recommendation offer preserves each profile's prior Windows fallback. Generation runs one low-priority process at a time, releases its model on exit and uses bounded cached audio through the existing SAPI output.

The same combined Preview identity and data are retained. Close Preview before installing `.tools/preview/delivery/FrameShift Command Preview_0.11.0-preview.2_x64-setup.exe`. Models are not bundled. Piper, Qwen Voice Designer, local servers and GPU acceleration are not integrated/verified and have no pretend controls. Master, public releases and production updates remain unchanged. The installer is provided for user acceptance and has not been run automatically.

[Installation, performance and limits](local-ai-voices.md) · [Current build/native receipt](local-ai-voices-verification.json) · [Native 1080×960 Settings](screenshots/voice-library/native-1080x960.png).

## Option 01 notification cards — 0.11.0-preview.3

The approved reference design is implemented in the shared popup/game renderer: large outline icons, bold white headings and compact recorded details. Exobiology uses green, Mining yellow and HGE orange, with lighter predicted/reported accents and deeper confirmed/recorded accents. Mixed mining reports and scan predictions never inherit a confirmed species shade just because their transport was a journal event. Sample cards retain both value estimates and add known genus separation; HGE timers use actual recorded signal expiry. Species-only scan cards, per-system dashboard summaries, all notification preferences and Windows/Kokoro voice features are retained.

[Behaviour, limits and setup](notification-reference.md) · [Preview 3 build/native receipt](notification-reference-verification.json) · [Actual component examples](screenshots/notification-reference/option-01-actual.png). Master, public releases and the production updater are unchanged. Close Preview before installing the combined Preview 3; it has not been installed automatically.


## Consistent Exobiology scan banner — 0.11.0-preview.4

Replaces the remaining minimal scan card with the shared Option 01 heading, large DNA icon, body line, species list and evidence badge. Predicted possibilities stay light green; personal identifications use deep green. Unknown species stay explicit. The native scan window reserves room for the header/badge while retaining adaptive row sizing. No detection, reward, preference, journal, replay, speech or production-updater changes.

Passed: TypeScript, the combined Windows build, 680 frontend tests, 126 Rust tests (two existing ignored) and 15 focused browser checks covering exact shared font/icon sizes, clipping, predicted/identified/unknown states and retained sample layouts. Actual Elite Dangerous foreground rendering remains a user acceptance check. [Two-species result](screenshots/exo-banner-consistency/game-440-2.png) · [Build/test receipt](exo-banner-consistency-verification.json). Close Preview before installing the combined Preview 4; it retains the same identity/data and has not been installed automatically.


## Resizable Current System Discoveries — 0.11.0-preview.5

Drag the bottom handle to stretch the three discovery panels vertically. Height persists automatically and is included in Save/Load layout. Keyboard resizing and an automatic-height reset are available; narrow layouts retain usable stacked panels and independent scrolling. Existing notifications, Exobiology styling and voice features remain intact. Passed TypeScript/combined build, 681 frontend tests and two real browser resize/persistence workflows. Master/public updates remain unchanged.

[Usage and screenshot](discovery-resize.md) · [Build/test receipt](discovery-resize-verification.json). Close Preview before installing the combined Preview 5; it retains the same identity/data and has not been installed automatically.

## Fleet Carrier companion — 0.11.0-preview.6

Adds the approved Option 01 Fleet Carrier overview and independent compact desktop jump overlay. Recorded ownership, schedules, services, unknown states, Commander selection and replay isolation are preserved across restart. Overlay settings include size/text scale, opacity, service row, lock, click-through, recovery and placement presets. Zero waits for journal confirmation. Uses the same combined Preview identity and data; no production update installation, public release or master merge.

[Usage, screenshots and limitations](carrier-companion.md) · [Build/test receipt](carrier-verification.json) · [Windows acceptance](carrier-native-verification.json). Close Preview before installing Preview 6; it has not been installed automatically.

## Approved stable v0.11.0 promotion

On 30 October 2026 the user authorised publication to all repositories. The combined Preview 6 feature set is promoted to private Master and public stable v0.11.0: offline Windows/Kokoro voice library, reference-style discoveries, resizable dashboard panels and the Fleet Carrier companion. The `preview` source branch remains the shared development branch. Preview 6 remains isolated and its production updater stays disabled. Stable uses the existing production identity/data and signed updater feed; no Preview data is copied automatically. See [release report](RELEASE-0.11.0.md). Historical Preview reports above describe their original builds.

## Approved stable v0.11.1 promotion — 2 November 2026

The user authorised promotion to the main repositories and README updates. Live Mining and Combat Operations are included in production v0.11.1. Master and Preview share the approved source; Preview 0.11.1-preview.1 remains an isolated test application with production updates disabled. Historical Preview-only limits above describe their original acceptance stage. [Stable release report](RELEASE-0.11.1.md).

## Stable v0.12.0 promotion — 2 November 2026

The user authorised publication to all repositories and updated READMEs. The combined Navigation, Spansh import, mining-estimate/collector and Guardian/Thargoid inventory changes are promoted together. Preview 0.12.0-preview.4 retains its isolated identity; production retains its existing data and updater trust. Earlier Preview-only statements describe historical test delivery. [Stable release report](RELEASE-0.12.0.md).

## Stable v0.12.1 promotion — 3 November 2026

The user authorised publication to all repositories and updated READMEs. Preview 5's simple route tracker, full-width Combat command panel, movable cards, persistent sessions and ship presentation are promoted together. Production keeps its existing identity, data and updater trust; Preview remains separate. Earlier dated acceptance sections retain their historical scope. [Stable report](RELEASE-0.12.1.md).

## Stable v0.12.2 promotion — 4 November 2026

The user authorised all repositories and README updates. The approved compact material cards and inventory overflow/retained-journal repair are promoted together. Production keeps its existing identity, data and updater trust; Preview keeps its isolated test identity. [Stable report](RELEASE-0.12.2.md).

## Historical Preview downloads

The Tactical HUD Phase 8 `2.0.0-rc.1` candidate predates the L8 localization packages. Its private draft contains the installers and verification files for that build. [Phase 8 candidate](https://github.com/Domo1702/frameshift-command/releases/tag/untagged-7c1a3809051ef551ed81) · [Release-readiness report](tactical-hud/PHASE-8-COMPLETION-REPORT.md)

| Build | App version | Windows x64 | Debian/Ubuntu x86-64 | RPM x86-64 | Linux x86-64 |
| --- | --- | --- | --- | --- | --- |
| [HUD Phase 7 Native VR](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase7) | `1.0.1-preview.7` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase7/FrameShift-Command-Preview-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase7/FrameShift-Command-Preview-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase7/FrameShift-Command-Preview-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase7/FrameShift-Command-Preview-linux-x86_64.AppImage) |
| [HUD Phase 6 Elite Intel Integration](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase6) | `1.0.1-preview.6` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase6/FrameShift-Command-Preview-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase6/FrameShift-Command-Preview-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase6/FrameShift-Command-Preview-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase6/FrameShift-Command-Preview-linux-x86_64.AppImage) |
| [HUD Phase 5 Adaptive HUD](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase5) | `1.0.1-preview.5` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase5/FrameShift-Command-Preview-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase5/FrameShift-Command-Preview-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase5/FrameShift-Command-Preview-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase5/FrameShift-Command-Preview-linux-x86_64.AppImage) |
| [HUD Phase 4 Combat Intelligence](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase4) | `1.0.1-preview.4` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase4/FrameShift-Command-Preview-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase4/FrameShift-Command-Preview-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase4/FrameShift-Command-Preview-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase4/FrameShift-Command-Preview-linux-x86_64.AppImage) |
| [Combined Preview 3](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-preview.3) | `1.0.1-preview.3` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-preview.3/FrameShift-Command-Preview-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-preview.3/FrameShift-Command-Preview-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-preview.3/FrameShift-Command-Preview-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-preview.3/FrameShift-Command-Preview-linux-x86_64.AppImage) |
| [HUD Phase 3 Exobiology](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase3) | `1.0.1-preview.2` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase3/FrameShift-Command-Preview-Tactical-HUD-Phase-3-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase3/FrameShift-Command-Preview-Tactical-HUD-Phase-3-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase3/FrameShift-Command-Preview-Tactical-HUD-Phase-3-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase3/FrameShift-Command-Preview-Tactical-HUD-Phase-3-linux-x86_64.AppImage) |
| [Combined 2.0.0 Preview](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-combined-preview) | `1.0.1-preview.1` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-combined-preview/FrameShift-Command-Preview-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-combined-preview/FrameShift-Command-Preview-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-combined-preview/FrameShift-Command-Preview-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-combined-preview/FrameShift-Command-Preview-linux-x86_64.AppImage) |
| [HUD Phase 1](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase1) | `0.12.4-preview.1` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase1/FrameShift-Command-Preview-Tactical-HUD-Phase-1-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase1/FrameShift-Command-Preview-Tactical-HUD-Phase-1-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase1/FrameShift-Command-Preview-Tactical-HUD-Phase-1-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase1/FrameShift-Command-Preview-Tactical-HUD-Phase-1-linux-x86_64.AppImage) |
| [HUD Phase 2](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase2) | `0.12.4-preview.2` | [EXE](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase2/FrameShift-Command-Preview-Tactical-HUD-Phase-2-windows-x64.exe) | [DEB](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase2/FrameShift-Command-Preview-Tactical-HUD-Phase-2-linux-x86_64.deb) | [RPM](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase2/FrameShift-Command-Preview-Tactical-HUD-Phase-2-linux-x86_64.rpm) | [AppImage](https://github.com/Domo1702/frameshift-command/releases/download/2.0.0-hud-phase2/FrameShift-Command-Preview-Tactical-HUD-Phase-2-linux-x86_64.AppImage) |

**Live Mining and Combat Operations are included in stable v0.12.2.** The shared Preview keeps the same features in its isolated test identity. Production uses its own existing data. [Cockpit guide, evidence limits and screenshots](operations-preview.md)

**Navigation is included in stable v0.12.2.** One clean screen imports completed Spansh routes and tracks progress. [Tracker guide](NAVIGATION-SIMPLE.md) · [File formats](NAVIGATION-IMPORT.md)

**Preview 0.12.2-preview.1** validated the compact Materials update in its isolated test identity. The stable build retains production data and update settings; Preview data is not migrated.

**Earlier Preview 0.12.4-preview.1** introduced full shutdown on main-window close and Elite Intel tab navigation. [Elite Intel developer protocol](ELITE-INTEL.md)
