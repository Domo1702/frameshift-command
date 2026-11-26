# User guide

## Connect your commander

Open **Settings → Journal Connection → Journal folder** to use the detected journal folder or browse. Wait for historical import to finish. The watcher reconnects to the saved folder after restart; disconnect retains cached records. Select the appropriate commander/Live/Legacy profile in the top bar.

Missing telemetry stays unknown. Credits between authoritative `LoadGame` balances may be estimates because not every transaction is covered. Historical loadouts are last-known records, not a guarantee of current outfitting on stored ships.

## Dashboard and replay

The default dashboard keeps three panels inside **Current System**: **Faction Influence**, **Predicted HGE Candidates**, and **Mining Hotspots**. Economy, population, coordinates and controlling faction stay visible below the system name. A compact framed **Station** bar remains beneath them, ending at the right edge of the controlling faction name above it, with its recorded station type above the station name and a decorative orbital-station background. Its width updates after window, font or faction changes. Long names wrap within the available space. Known arrival distance in Ls is available on hover. Unknown details stay unknown; the artwork is not a photo of the named station. The banner is approximately **25% shorter**. **CMDR name** and credits appear above the hull; credits update as recorded payments and receipts arrive. A one-time upgrade recalculates cached balances from retained journals, preserving other inventory and preferences. The banner shows a static **2D hull illustration**, hull type and recorded custom name for your current ship. It updates when the journal reports a ship change; unavailable hulls stay explicitly unavailable.

Below the ship name, **Jump range**, **DPS** and **Shield MJ** use the recorded fit. Current unboosted range uses a matching main-ship Status with fresh fuel/cargo and Loadout mass; if unavailable, the last journal **maximum** is explicitly marked **max**. Temporary jet-cone/injection boosts are excluded. DPS is fitted weapon burst output from actual engineering modifiers or base catalog attributes, before target resistance, falloff, reloads or capacitor limits. Shield MJ is calculated maximum fitted capacity, including observed strength/booster modifiers, not live remaining shield health. Hover for the basis. Unsupported, stale or incomplete calculations show **Unavailable**, not invented values. Credits reconcile at authoritative LoadGame/PlayerBalance observations; other changes depend on journal transaction coverage.

**Active Missions** is a separate full-width widget directly below Current System. It lists all recorded active missions, their destination system/station, reward and remaining hours/minutes. Long lists scroll. Missing rewards/deadlines remain unknown. A reported elapsed deadline does not complete a mission; journal completion, failure or abandonment removes it. **Open Missions** opens the full page. Mission-board offers are not supplied by journals.

**Materials Inventory** and **Engineers** share the next row on wide screens and stack on portrait screens. **Traders**, **AI Search** and the artwork panel follow. The dashboard Ship Builder widget is removed; the complete **Ships & Builds** page retains its planner, stored modules, photos and local 3D viewer. Open an owned ship's **View ship model** to use that viewer.

Portrait windows, including 1080×1920 monitors, use readable full-width cards. HGE, Mining and faction panels stack inside Current System. Search ranges and Copy buttons retain their functionality. Upgrading from version 0.2.1 removes the retired ship widget, places missions after Current System and reveals it in active and saved layouts, while retaining other panel choices and display/search preferences. Older version-1 layouts adopt the default, with a migrated saved copy. Subsequent Customize choices persist normally.

Choose **Customize** to move widgets, cycle their supported sizes and hide/show panels. Save/load a layout or reset the default. Layout and compact mode persist. **Settings → Display & Replay → Window → Always on top** applies to this session. Resize/move the window with standard Windows controls.

The dashboard **Materials Inventory** widget switches between Raw, Manufactured and Encoded. By default it shows recorded materials below **25% of capacity**, sorted by depletion. Targets are G1 75, G2 63, G3 50, G4 38 and G5 25. Each row shows stock, target and how many to collect. Adjust the percentage or turn off **Low stock only** to see other recorded stock; these preferences persist. A journal update that reaches the target removes the low-stock reminder. Missing quantities/capacities remain unassessed; missing materials are not assumed to be zero.

**Try simulated replay** loads separate demo state. **Advance replay** changes system, materials and an HGE observation. A simulated banner remains visible. Reconnect the real journal folder to leave replay; demo inventory/builds are not merged into real records.

## System arrival notices

Small centred notices appear on any page for **three seconds**, with a progress line and early-dismiss X. They keep keyboard focus and other controls available and play no sound. **Settings → Notifications & Overlay → Discovery Alerts** controls all notices.

**Potential HGE materials** appears immediately after a live jump when the current journal faction allegiance and active-state rules match. No Nav Beacon/FSS scan or network request is required. It is labelled **Predicted**, not a confirmed signal or guaranteed material. Pending states and missing conditions are not inferred. **High Grade Emissions confirmed** still requires an actual unexpired live journal signal with its original observation/lifetime.

**Pristine hotspot confirmed** requires positive mapped hotspot counts plus pristine reserves on the parent body, matched to the same current system/address and ring. Journal mapping is identified as Mapped; optional Spansh searches provide actual current-system Reported mappings with pristine reserves. Ring composition and nearby-system candidates alone never trigger it. Report or scan latency can delay this notice.

Each kind notifies once per visit. If multiple notices arrive together, they queue and each receives its own three seconds. Leaving, switching profiles, disabling alerts or entering replay clears the queue. Startup/history imports remain quiet.

## Portrait monitors and ship viewer

Narrow windows automatically use an icon navigation rail. The top-left button expands the menu; **Settings → Display & Replay → Interface** saves Standard, Large or Extra large text and your navigation preference. Large is the default, with stronger contrast and larger key readings. System details stay visible under the system name. The minimum window width is 560 pixels.

The viewer in **Ships & Builds → Owned ships → View ship model** show hull-specific artwork. **Import 3D mesh** opens a local GLB or STL file and remembers it for that hull across restart and ship changes. Drag to rotate, scroll to zoom, or use Auto rotate, Zoom and Reset view. Focus the viewer for arrow-key rotation, +/- zoom and Home to reset. Auto rotation pauses while the viewer is off screen or the application is hidden.

The current visual now alternates with a matching ship photo every **30 seconds**. Photos for 48 ship types are bundled locally: 47 from Frontier's public ship pages and the Cobra Mk IV from Inara. **Hull** and **Photo** select either view; the pause button stops the slideshow and Play resumes it. Using an imported 3D model by dragging pauses the slideshow so it does not interrupt you. The imported model remains mounted while its photo is shown, preserving the camera view. Changing hull resets to that hull's current visual and matching image. Missing/failed images keep the current visual; photos show reference paint jobs, not your live customization.

Use a complete hull STL or self-contained, uncompressed GLB with embedded textures, below 25 MB and 400,000 triangles. Imported meshes stay on this computer in WebView storage, separate from SQLite backups. Replace/remove affects only the selected hull. An STL uses a neutral material; the app does not infer your paint job or ship kit. Without a mesh, the card explicitly shows a **2D hull illustration**. No official 3D mesh download API is integrated; obtain a suitable file from its creator, for example [Kahnindustries' Anaconda fan model](https://cults3d.com/en/3d-model/game/anaconda-2-part-elite-dangerous), under that creator's terms.

## Inventory and progression

The Engineers dashboard widget and both progress/location lists in **Engineers** group records into **In this system**, **Within 100 LY**, **100–500 LY**, **500–1,000 LY** and **1,000+ LY**, sorted nearest first within each group. Unknown positions go into **Distance unavailable**. The widget scrolls through every recorded engineer. Each entry shows its distance and destination system; journal jumps recalculate and reorder immediately. Distances use your latest journal coordinates, known local system coordinates or the bundled public EDSM reference for the 38 home systems. They are straight-line system distances, not jump-route lengths or station arrival distances. Location knowledge does not establish access or permits; invited requirements remain visible.

**Materials → Inventory** groups Raw, Manufactured and Encoded records into cards with grade markers, owned/capacity bars and planned shortages. Search, type, Grade 1–5 and favorites filters work together; **Clear filters** resets them. Source/freshness details expand on each card. The former overall summary squares are removed. Required/shortage quantities aggregate the selected commander's saved builds; they are planning requirements, not reserved inventory. Cargo, backpack and ship-locker disclosures show available snapshots.

**Materials → Trade planner** contains the material conversion calculator. Choose a type, the material to give/receive and the requested quantity. Calculations use recorded quantities and preserve unknown stock; planning does not change inventory. The Traders page contains station searches.

Ships displays observed ships, known loadouts and stored modules. Engineers combines journal access with sourced locations/requirements and partial rank checks.

**Engineers** shows **Engineering types** on both progress and reference cards, with maximum supported grades. Your recorded access grade is separate. Odyssey cards list their specific suit/weapon upgrades. Search accepts engineering types as well as names. Service facts were checked against [Inara](https://inara.cz/elite/engineers/) on 2026-10-13 and work offline.

Use **Pinned blueprint (manual)** to record the blueprint you pinned in game. Choices include the module, readable blueprint and supported catalog grade. **Other / enter manually** saves a custom note; **None recorded** clears the app record. Both card lists stay synchronized. Existing plans are retained with missing module identity explicit until replaced. Records save per commander/Live/Legacy profile and separately for replay; the app does not read or change your in-game pin. Odyssey engineers use **Saved upgrade (manual)** for local notes. Failed saves retain the previous record and manual draft. Missing catalog recipes may be recorded manually, without creating planner recipes.

**Engineers** displays 38 local portraits beside names in both Commander Progress and the reference cards, sourced from the public Inara page. Images work offline without sharing commander information. An unknown engineer or failed image keeps a shield placeholder.

The dashboard **Engineers** widget uses the same local portraits. Invited entries show a compact **To unlock** panel with the required donation/action and base/system; invitation conditions and onward referral details expand on demand. Live Unlocked updates remove the panel while retaining the portrait. The widget scrolls through all recorded engineers grouped nearest first; its header arrow opens the full Engineers page.

For **Invited** engineers, **To unlock** shows the required donation/action and base/system directly on the progress card. Elvira Martuuk, for example, needs 3 Soontill Relics at Long Sight Base in Khun. Expand invitation conditions for the prerequisite/reference details; use the Inara link for the engineer's page. Odyssey tasks and donations for referrals to other engineers are distinct. Partial donations, task counts and current supplies are not inferred; a journal **Unlocked** update removes the invitation requirement panel.

Recorded and stored components use localized game names or the bundled display-name tables, with class/rating and weapon mount information when available. Armour, slot and engineering labels are readable even when the journal supplies localization tokens. The Components search accepts readable names and technical symbols.

**Components** has a **Category** filter with functional groups such as **Frame Shift Drives** and **Cargo Racks**, plus **Size**, text search and **Clear filters**. **All Categories** restores all module groups. The Category table column is omitted. After enabling **Settings → Providers & Privacy → Spansh**, press **Find nearest** on a component to search exact reported stock within 100 LY of your latest journal position. The seller column shows system, station, distance, stock observation date and retrieval date. **Copy** copies only the system name. Optional **Large landing pad only** restricts the search. A journal system/coordinate or commander change clears old nearest results; the filters remain. Narrow windows prioritize module and seller columns, with mass/power/base cost below the module name.

These are community stock reports, not guaranteed availability or access. Unknown positions and replay disable searches. Pre-engineered rewards are not ordinary station stock. If the nearest 50 station reports contain only other variants, **Search next 50 reports** continues, up to 1,000 reports. Provider errors remain explicit, and stale cached results keep their original dates.

**Ships & Builds → Stored modules** has **Module type** and **Size** filters that work together. Module names consistently include class/rating, such as **5A Frame Shift Drive** or **6C Shield Generator**, including localized journal names. Size and storage-slot columns are omitted. Utility modules use class 0; armour keeps its hull-specific finish name. Missing metadata is not invented. Standard/SCO drives share the FSD type filter. **Clear filters** restores the full snapshot. Transfer estimates use hours/minutes, rounded up to the next minute; missing/invalid estimates stay unknown.

Missions displays accepted missions/history/progress. The stop planner orders up to 20 selected destinations with known coordinates. Missing destinations are listed, with optional EDSM coordinate lookup when opted in. Distances are straight-line legs; review jump range, fuel, permits, deadlines and station stops separately.

## Draft builds

Open **Ships & Builds → Build planner**, select a hull and start empty or choose a role preset. Presets are starting selections, not optimized complete fits. Choose compatible modules, priorities and supported engineering options. Supported deterministic statistics and unsupported effects are clearly distinguished.

Save, duplicate, compare or export/import FrameShift JSON or SLEF loadouts. Multiple SLEF loadouts can be reviewed individually. Unsupported modules, engineering and partial quality remain flagged; incomplete imports do not claim a complete range. Saves belong to the selected commander; unassigned local drafts can be shared.

Choose engineering and **Plan all grades** to populate remaining rolls from G1 through your target. Defaults assume G5 engineer reputation; adjust each grade for actual reputation and completed progress. Saved-build shortages use the selected budget. Experimental stat effects and advanced combat/thermal calculations remain incomplete.

**Find jump fit** searches compatible base FSD/power-plant combinations under your cost/cargo constraints, with other choices held fixed. Review and apply a candidate to the draft, then save explicitly. Basic shield/hull figures cover unengineered models; unavailable figures indicate an unsupported fit or modifier.

Compatible recorded stored modules can supply a base fitting choice. Review recorded engineering separately; this does not transfer a game module or change your inventory.

## Galaxy, traders, HGE and mining

Enable EDSM in Settings, then query the current or an entered system in Live Galaxy. Current-system enrichment refreshes on jumps when opted in. Cache/throttling and source labels are visible. A recent retrieval does not prove recent community observations; provider failure leaves local tracking operational.

Enable **Spansh nearby searches** separately in Settings. Traders and Live Galaxy accept a reference system and radius up to 100 LY. HGE and Mining tab searches offer **100, 250, 500, 1,000 and 5,000 LY**, starting at **100 LY**. HGE shares its saved choice between the dashboard and manual candidate search; Mining shares a separate saved choice across hotspots, ring candidates, planetary raw searches, Rhino locations and selling markets. Manual searches have 50 source rows per page. Source/cached/retrieval labels remain visible. A record update is not necessarily a faction-specific observation.

Traders searches Raw/Manufactured/Encoded categories with optional pad/planetary filters. Material conversion planning is in **Materials → Trade planner**, with whole exchange bundles, projected quantities and affordability from recorded inventory.

HGE Finder displays discovered local signals. Countdown uses original event time plus reported lifetime, never resetting on restart. Missing lifetime stays unknown. **Candidate systems** selects a desired material and searches matching faction state/allegiance. These are predictions based on community conditions, without guaranteed drops or a claim that a signal exists.

Mining has three views: **Asteroid mining**, **Planetary raw materials** and **Rhino surface mining**. Asteroid mining shows local scanned hotspots, all indexed ring-signal commodities, and ring-type candidates for 34 asteroid resources such as Gold and Osmium. Ring candidates require prospecting to confirm the selected commodity; they do not establish a hotspot. Composition alone does not establish a hotspot. Nearby selling markets show positive demand/price and a market observation within your age limit. Nearby recent reports are preferred within the nearest source page; move through pages for more matches. Hotspots use the ring signal date and markets use their market observation date. Changing the Mining range updates every mining search control; press Search nearby to run the new search. The dashboard Mining Hotspots pane continues to show local journal scans. Cargo estimates use listed price and capped demand, without bulk-sale effects, travel costs or a price guarantee.

## Assistant and troubleshooting

See `API-CONFIGURATION.md` for key/consent setup. AI is on demand and text-only, with bounded local/catalog/saved-draft/cached-report tools. Provider consent must be enabled for cached community reports. Run fresh searches from the galaxy screens. Starter proposals display local calculations for review; **Apply draft to planner** opens an editable draft, followed by an explicit save. Paid API behavior remains unverified.

If state appears stale, inspect connection/diagnostics, verify the selected commander and reconnect the correct folder. Cached labels are expected for historical/disconnected observations. Export a backup before recovery; follow the README's preservation/restore procedure.

In HGE Finder → Candidate systems, search nearby and click Copy beside a system name. Paste into the in-game galaxy-map search. Copied confirms success; if clipboard access is unavailable, select the name and use Ctrl+C. Only the system name is copied, without distance or faction details.

### Automatic dashboard HGE candidates (0.1.19)

Enable Allow Spansh nearby searches. The initial location and every FSDJump/CarrierJump scan all eight supported HGE materials within your selected range (100 LY by default), including while another tab is open. The dashboard shows one preferred nearby reported system per material, its distance, copy button and source record date. Scroll the pane for remaining materials. Use the pane’s range selector to choose 100, 250, 500, 1,000 or 5,000 LY; changing it immediately scans the new range. Refresh manually with the refresh icon if needed. Matching faction conditions are mandatory; distance and general system-record age determine the preference among the returned nearest records. Recent record does not prove a fresh HGE or faction-specific observation. Several materials can name the same system. No matching record or a provider failure is shown explicitly. The list resets to the new origin when you jump; replay stays offline. These are predicted faction conditions, not confirmed emissions or guaranteed drops. Journal-confirmed HGEs remain under HGE Finder → Confirmed local.

### Planetary raw and Rhino mining (0.1.20)

Choose **Planetary raw materials** to select any of the 28 raw engineering materials by name and grade. Searches return landable bodies with a positive reported material percentage, plus distance, arrival distance, gravity, volcanism and body-record date. The percentage is body composition, without claiming a drop probability or a precise deposit. Spansh currently indexes 25 of these materials; Boron, Lead and Rhenium remain selectable for recorded stock, with their unavailable planetary search clearly labelled.

Choose **Rhino surface mining** to search landable bodies with reported Planetary Mining Location counts. The original signal observation date is shown independently of the body date. These records do not identify site-specific ore contents, density or coordinates. Map and inspect locations in game. The 13 new Rhino commodities and other metal/mineral resources are selectable in **Nearby Selling Markets**, which remains visible in all three modes. Its catalogue also includes traded/refined resources; a selling record alone does not establish a mining source.

**Recorded Planetary Scans** combines journal Scan material percentages and SAASignalsFound mapped signals for the same body. Their separate original dates are retained, and old retained journals are backfilled once on upgrade. Planetary signals remain separate from ring hotspots. Journal files and recorded inventory are unchanged.

Recorded planetary scans default to the current system, with All observed systems and a system/body/material search. At most 100 matching bodies render at once; refine the search to find a specific historical record.

### Polished dashboard (0.1.21)

HGE rows retain material labels for identification, followed by system, distance, Predicted/Pinpointed and Copy. **Predicted** means community faction conditions match. **Pinpointed** means the current visit contains a journal-confirmed HGE with a known, unexpired lifetime in that exact candidate system. It confirms a signal location, while its material remains predicted. Expiry or leaving the visit removes Pinpointed. Unknown lifetime, old observations, other systems and simulated replay cannot become Pinpointed.

Dashboard record dates and cache/source states are available on row hover; HGE Finder keeps the detailed reports. Current-system details stay visible below the name, with the original observation time on hover. Header counts and navigation remain, while trader tabs sit below the header. Material replenishment controls, invited engineer requirements, ship viewer/planner, copy buttons and saved layouts remain available. Active Missions describes accepted journal missions.

### Application updates (0.2.0)

The installed app checks for newer releases on startup and every six hours. **Update available** shows the version and **What’s new**. Choose **Update now** to download, verify and install, or **Remind me later** to dismiss the notice for this session. Windows closes the app during installation and requests restart. Your existing settings, builds and journal records are kept. **Settings → Data & Updates → Application Updates** provides **Check for updates**, last check time and a saved automatic-check toggle. Manual checks remain available when automatic checks are off. Offline checks can be retried without affecting local tracking. Install 0.2.0 manually once if coming from 0.1.24 or earlier. Downloads are public and require no GitHub account; source remains private.

### Automatic nearby Mining Hotspots (0.2.1)

The dashboard **Mining Hotspots** panel and optional separate mining widget now work like HGE's nearby pane. With Spansh enabled, startup, jumps and range changes search the supported ring-hotspot commodities while any page is open. Choose **100, 250, 500, 1,000 or 5,000 LY**; the choice is saved and shared with the Mining tab. The scrollable list shows one preferred hotspot per commodity, with system **Copy**, distance, ring and count. **Mapped** means a journal scan; **Reported** means an actual community ring signal. **Pristine** appears only with known matching reserve metadata. Current-system mapped rings appear at **0 LY** even offline. Results arrive progressively during the paced scan; refresh manually with the refresh icon. Record dates are on hover. Replay labels simulated rows and performs no searches.
