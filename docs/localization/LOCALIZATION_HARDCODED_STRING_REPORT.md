# Phase L2 hardcoded string report

Reproduce with `npm run localization:audit -- --details`. The current frontend pass reports 317 candidates. The native lexical pass separately reports 471 review candidates from Rust and native HUD sources. These two scan totals use different evidence and neither is a claim of unique customer-visible copy.

The frontend scanner follows JSX text and common accessibility/property contexts, labels in object assignments, probable UI feedback and selected exceptions. It ignores tests, vendored code and generated bindings. It omits unrestricted raw literals and will miss some values in dynamic maps, composition, templates, CSS and native dispatch. Common technical acronyms, brand names, paths, IDs and symbol-only values are intentionally outside automatic conversion.

Individual findings below specify an exclusion or deferral where established. Review rows remain open because their exact user-facing consumption was not proven. The English master and the existing L0 inventory remain the source of truth for strings migrated or beyond the scanner.

## Frontend candidates

| Source | Namespace | Context | English candidate | Disposition | Known key |
| --- | --- | --- | --- | --- | --- |
| src/App.tsx:118 | navigation | configuration | settings | Remaining candidate | — |
| src/components/ArrivalAlerts.tsx:52 | notifications | error review | No Spansh answer | Diagnostic / user-facing review required | — |
| src/components/ArrivalAlerts.tsx:90 | notifications | configuration | High Grade Emissions confirmed | Remaining candidate | — |
| src/components/ArrivalAlerts.tsx:91 | notifications | configuration | &#96;${o.hge} active journal-confirmed ${o.hge === 1 ? 'signal' : 'signals'}. Signals may expire.&#96; | Remaining candidate | — |
| src/components/ArrivalAlerts.tsx:116 | notifications | configuration | Potential HGE materials | Remaining candidate | — |
| src/components/CombatPanelLayout.tsx:68 | combat | feedback | Panel arrangement could not be loaded. Reopen Combat to retry. | Remaining candidate | — |
| src/components/CombatPanelLayout.tsx:130 | combat | feedback | Panel arrangement could not be saved. Retry to keep the current positions. | Remaining candidate | — |
| src/components/Commodities.tsx:330 | trade | feedback | No qualifying route among these reported pages and constraints. No exhaustive galaxy-wide search is claimed. | Remaining candidate | — |
| src/components/Commodities.tsx:346 | trade | feedback | Route saved to the planner. Prices remain dated observations. | Remaining candidate | — |
| src/components/Commodities.tsx:352 | trade | feedback | &#96;This buyer is not verified compatible with the current ship's ${shipContext.pad} landing requirement.&#96; | Remaining candidate | — |
| src/components/Commodities.tsx:360 | trade | feedback | Search Trade Routes to find a verified source before pairing this buyer. | Remaining candidate | — |
| src/components/Commodities.tsx:366 | trade | feedback | No trade fits the known cargo, budget, supply and demand constraints. | Remaining candidate | — |
| src/components/Commodities.tsx:783 | trade | feedback | &#96;Could not save EDData consent: ${failure}&#96; | Remaining candidate | — |
| src/components/Commodities.tsx:805 | trade | feedback | Saved search in Market Alerts. Set a price threshold and enable checks there. | Remaining candidate | — |
| src/components/ConsoleArtworkStatus.tsx:18 | dashboard | feedback | Snapshot refresh unavailable | Remaining candidate | — |
| src/components/DockedLocation.tsx:196 | dashboard | configuration | Traders | Remaining candidate | — |
| src/components/ExplorerOperations.tsx:98 | exploration | feedback | &#96;Could not save Explorer preferences: ${e}&#96; | Remaining candidate | — |
| src/components/ExplorerOperations.tsx:103 | exploration | feedback | &#96;Could not load Explorer preferences: ${e}&#96; | Remaining candidate | — |
| src/components/FleetCarrier.tsx:336 | trade | JSX text | Tritium | Proper name or example | — |
| src/components/HgeOperations.tsx:226 | exploration | configuration | The HGE Finder cannot search right now. | Remaining candidate | — |
| src/components/HgeOperations.tsx:235 | exploration | configuration | The search was replaced. | Remaining candidate | — |
| src/components/MarketResults.tsx:30 | trade | feedback | Copied | Remaining candidate | — |
| src/components/MarketResults.tsx:31 | trade | feedback | Clipboard unavailable | Remaining candidate | — |
| src/components/MaterialDetails.tsx:77 | engineering | error review | Stored personal locations are invalid; the original data has been preserved. | Diagnostic / user-facing review required | — |
| src/components/MaterialDetails.tsx:117 | engineering | feedback | &#96;${kind} copied&#96; | Remaining candidate | — |
| src/components/MaterialDetails.tsx:120 | engineering | feedback | Clipboard unavailable. Select and copy the displayed text manually. | Remaining candidate | — |
| src/components/MaterialDetails.tsx:151 | engineering | error review | Confirm this is a location you personally verified. | Diagnostic / user-facing review required | — |
| src/components/MaterialDetails.tsx:170 | engineering | feedback | Personal location saved separately from reference sites. | Remaining candidate | — |
| src/components/MaterialDetails.tsx:505 | engineering | JSX text | required | Remaining candidate | — |
| src/components/MaterialDetails.tsx:627 | engineering | feedback | Added to watchlist | Remaining candidate | — |
| src/components/MiningEstimates.tsx:53 | mining | feedback | Looking up nearby dated sell prices… | Remaining candidate | — |
| src/components/MiningEstimates.tsx:113 | mining | feedback | &#96;${Object.keys(quotes).length} price estimates saved.${errors.length ? ' ' + errors.join(' · ') : ''}&#96; | Remaining candidate | — |
| src/components/MiningEstimates.tsx:131 | mining | feedback | Enter a positive credit value per tonne, or leave blank to remove an override. | Remaining candidate | — |
| src/components/MiningEstimates.tsx:140 | mining | feedback | Manual price estimates saved. | Remaining candidate | — |
| src/components/MiningEstimates.tsx:161 | mining | feedback | Stopped. The current provider request may finish in its cache. | Remaining candidate | — |
| src/components/MiningOperations.tsx:917 | mining | feedback | System name copied | Remaining candidate | — |
| src/components/MiningOperations.tsx:919 | mining | feedback | Clipboard unavailable. Select the system name and press Ctrl+C. | Remaining candidate | — |
| src/components/MissionRoute.tsx:67 | navigation | error review | &#96;Coordinates unavailable: ${system}&#96; | Diagnostic / user-facing review required | — |
| src/components/NavigationRuntime.tsx:92 | navigation | configuration | Carrier departure approaching | Remaining candidate | — |
| src/components/NavigationRuntime.tsx:109 | navigation | configuration | Insufficient recorded Tritium | Remaining candidate | — |
| src/components/NavigationRuntime.tsx:110 | navigation | configuration | &#96;Estimated deficit: ${budget.deficit?.toFixed(0)} t including reserve&#96; | Remaining candidate | — |
| src/components/NavigationWorkspace.tsx:124 | navigation | feedback | System copied | Remaining candidate | — |
| src/components/NavigationWorkspace.tsx:127 | navigation | feedback | Clipboard unavailable. Select the system name to copy it manually. | Remaining candidate | — |
| src/components/NavigationWorkspace.tsx:170 | navigation | feedback | Route saved and tracking | Remaining candidate | — |
| src/components/NavigationWorkspace.tsx:171 | navigation | feedback | Route saved | Remaining candidate | — |
| src/components/NavigationWorkspace.tsx:299 | navigation | JSX text | stops | Remaining candidate | — |
| src/components/Notifications.tsx:1086 | notifications | feedback | Test queued. Return to the game within 30 seconds. | Remaining candidate | — |
| src/components/Notifications.tsx:1091 | notifications | configuration | Game overlay test | Remaining candidate | — |
| src/components/Notifications.tsx:1093 | notifications | configuration | Test notification — no live discovery. Your game controls remain active. | Remaining candidate | — |
| src/components/Notifications.tsx:1108 | notifications | feedback | Sample test queued. Return to the game within 30 seconds. | Remaining candidate | — |
| src/components/Notifications.tsx:1113 | notifications | configuration | Genetic sample recorded | Remaining candidate | — |
| src/components/Notifications.tsx:1114 | notifications | configuration | Synthetic sample test | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:964 | combat | configuration | Current Scanned Target | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1045 | combat | configuration | My Ship — Combat Status | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1050 | combat | configuration | Combat Session | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1065 | combat | configuration | Recent Combat Events | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1074 | combat | configuration | Recent Scans · Not Live Contacts | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1083 | combat | configuration | Weapon & Utility Loadout | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1232 | combat | feedback | Mining view preference could not be loaded. | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1249 | combat | feedback | Mining view preference could not be saved. | Remaining candidate | — |
| src/components/OperationsCockpit.tsx:1260 | combat | feedback | Mining view preference could not be saved. | Remaining candidate | — |
| src/components/PowerplayOperations.tsx:458 | powerplay | JSX text | Zachary Hudson | Proper name or example | — |
| src/components/Settings.tsx:597 | settings | configuration | Export SQLite backup | Remaining candidate | — |
| src/components/Settings.tsx:603 | settings | feedback | Consistent SQLite backup exported. | Remaining candidate | — |
| src/components/ShipBuilder.tsx:132 | commander | feedback | Imported as a local draft. Review warnings and save to keep it. | Remaining candidate | — |
| src/components/ShipBuilder.tsx:175 | commander | feedback | Build saved locally. Your actual ship and recorded inventory are unchanged. | Remaining candidate | — |
| src/components/ShipBuilder.tsx:289 | commander | feedback | Stored module catalog base fit copied to the draft; recorded engineering and actual storage are unchanged. | Remaining candidate | — |
| src/components/ShipBuilder.tsx:382 | commander | feedback | Saved build deleted. | Remaining candidate | — |
| src/components/ShipBuilder.tsx:406 | commander | feedback | Module configuration applied to this draft. | Remaining candidate | — |
| src/components/ShipModelCanvas.tsx:198 | commander | error review | Use a mesh with fewer than 400,000 triangles. | Diagnostic / user-facing review required | — |
| src/components/ShipModelCanvas.tsx:204 | commander | error review | The model has no usable geometry. | Diagnostic / user-facing review required | — |
| src/components/ShipVisual.tsx:52 | commander | feedback | Local model storage is unavailable. | Remaining candidate | — |
| src/components/ShipVisual.tsx:64 | commander | feedback | Saved for this hull. | Remaining candidate | — |
| src/components/ShipVisual.tsx:65 | commander | feedback | Model opened, but local storage could not save it. | Remaining candidate | — |
| src/components/ShipVisual.tsx:80 | commander | feedback | Opening model… | Remaining candidate | — |
| src/components/ShipVisual.tsx:94 | commander | feedback | Removed saved model for this hull. | Remaining candidate | — |
| src/components/ShipVisual.tsx:96 | commander | feedback | Could not remove the saved model. | Remaining candidate | — |
| src/components/SystemSearch.tsx:637 | exploration | feedback | Destination saved locally for this Commander. | Remaining candidate | — |
| src/components/SystemSearch.tsx:1419 | exploration | feedback | Station saved locally. | Remaining candidate | — |
| src/components/explorer/ExobiologySettings.tsx:70 | settings | feedback | Canonn cache cleared. Local journal observations are retained. | Remaining candidate | — |
| src/components/explorer/ExplorerEarningsStrip.tsx:25 | exploration | configuration | Estimated Cartographics | Remaining candidate | — |
| src/components/explorer/ExplorerEarningsStrip.tsx:34 | exploration | configuration | Estimated Exobiology | Remaining candidate | — |
| src/components/explorer/ExplorerRoute.tsx:62 | exploration | error review | CSV exceeds 5 MB | Diagnostic / user-facing review required | — |
| src/components/explorer/ExplorerSimpleOverview.tsx:414 | exploration | presentation property | compact | Protocol contract | — |
| src/components/powerplay/PowerplayPanels.tsx:454 | powerplay | JSX text | Power: | Remaining candidate | — |
| src/components/powerplay/PowerplaySettings.tsx:56 | settings | feedback | &#96;${n ?? 0} cached searches cleared. Local journal records, targets and provider backoff retained.&#96; | Remaining candidate | — |
| src/components/studio/StoredModulesView.tsx:81 | commander | feedback | Module information copied. | Remaining candidate | — |
| src/components/system-search/SystemPanels.tsx:742 | exploration | feedback | &#96;Ordered route: ${formatNumber(ordered.distance)} LY between known coordinates; individual jump routing is not modelled.&#96; | Remaining candidate | — |
| src/components/tactical-hud/ExobiologyIntelligence.tsx:272 | exobiology | feedback | Saved. | Remaining candidate | — |
| src/components/tactical-hud/IntelligenceConsole.tsx:26 | overlay | configuration | Enter a JSON object. | Remaining candidate | — |
| src/components/tactical-hud/MiningIntelligence.tsx:343 | mining | feedback | Saved. | Remaining candidate | — |
| src/components/tactical-hud/TacticalHudSettings.tsx:1189 | overlay | feedback | Could not update notification history. | Remaining candidate | — |
| src/components/tactical-hud/VrSettings.tsx:136 | overlay | feedback | VR layout imported. | Remaining candidate | — |
| src/components/tactical-hud/VrSettings.tsx:138 | overlay | feedback | Choose a FrameShift VR layout JSON file under 16 KiB. | Remaining candidate | — |
| src/lib/build-parts.ts:125 | common | configuration | The build no longer matches the catalog. | Remaining candidate | — |
| src/lib/build-parts.ts:132 | common | configuration | That ship is not in the fleet. | Remaining candidate | — |
| src/lib/build-parts.ts:137 | common | configuration | That ship is a different hull from the build. | Remaining candidate | — |
| src/lib/build-parts.ts:145 | common | configuration | No recorded loadout is available for that ship. | Remaining candidate | — |
| src/lib/builder.ts:232 | common | error review | Invalid grade progression | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:265 | common | error review | Invalid remaining roll budget | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:266 | common | error review | Recipe unavailable | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:275 | common | error review | Experimental recipe unavailable | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:367 | common | error review | Invalid build file | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:379 | common | error review | Unsupported FrameShift build schema | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:382 | common | error review | &#96;Invalid build metadata: ${key}&#96; | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:388 | common | error review | Invalid import warnings | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:394 | common | error review | Malformed module assignment | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:402 | common | error review | Enter a positive budget and nonnegative cargo requirement | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:407 | common | error review | This hull has no frame shift drive or power plant slot | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:441 | common | error review | Invalid draft proposal | Diagnostic / user-facing review required | — |
| src/lib/builder.ts:468 | common | error review | Unsupported draft proposal | Diagnostic / user-facing review required | — |
| src/lib/elite-intel.ts:29 | common | configuration | Dashboard | Remaining candidate | — |
| src/lib/elite-intel.ts:30 | common | configuration | System Search | Remaining candidate | — |
| src/lib/elite-intel.ts:31 | common | configuration | HGE Finder | Remaining candidate | — |
| src/lib/elite-intel.ts:32 | common | configuration | Missions | Remaining candidate | — |
| src/lib/elite-intel.ts:35 | common | configuration | Materials | Remaining candidate | — |
| src/lib/elite-intel.ts:38 | common | configuration | Raw | Protocol contract | — |
| src/lib/elite-intel.ts:39 | common | configuration | Manufactured | Protocol contract | — |
| src/lib/elite-intel.ts:40 | common | configuration | Encoded | Protocol contract | — |
| src/lib/elite-intel.ts:41 | common | configuration | Trade planner | Protocol contract | — |
| src/lib/elite-intel.ts:46 | common | configuration | Commodities | Remaining candidate | — |
| src/lib/elite-intel.ts:49 | common | configuration | Buy | Protocol contract | — |
| src/lib/elite-intel.ts:50 | common | configuration | Sell | Protocol contract | — |
| src/lib/elite-intel.ts:51 | common | configuration | Trade Routes | Protocol contract | — |
| src/lib/elite-intel.ts:52 | common | configuration | My Cargo | Protocol contract | — |
| src/lib/elite-intel.ts:57 | common | configuration | Engineering | Remaining candidate | — |
| src/lib/elite-intel.ts:60 | common | configuration | Overview | Protocol contract | — |
| src/lib/elite-intel.ts:61 | common | configuration | Engineering Planner | Protocol contract | — |
| src/lib/elite-intel.ts:62 | common | configuration | Unlock Tree | Protocol contract | — |
| src/lib/elite-intel.ts:63 | common | configuration | Pinned Blueprints | Protocol contract | — |
| src/lib/elite-intel.ts:68 | common | configuration | Ships & Builds | Remaining candidate | — |
| src/lib/elite-intel.ts:71 | common | configuration | My Fleet | Protocol contract | — |
| src/lib/elite-intel.ts:72 | common | configuration | Stored Modules | Protocol contract | — |
| src/lib/elite-intel.ts:73 | common | configuration | Build Planner | Protocol contract | — |
| src/lib/elite-intel.ts:74 | common | configuration | Saved Builds | Protocol contract | — |
| src/lib/elite-intel.ts:77 | common | configuration | Mining | Remaining candidate | — |
| src/lib/elite-intel.ts:78 | common | configuration | Combat Operations | Remaining candidate | — |
| src/lib/elite-intel.ts:79 | common | configuration | Route Planner | Remaining candidate | — |
| src/lib/elite-intel.ts:82 | common | configuration | Explorer | Remaining candidate | — |
| src/lib/elite-intel.ts:85 | common | configuration | Overview | Protocol contract | — |
| src/lib/elite-intel.ts:86 | common | configuration | Active Route | Protocol contract | — |
| src/lib/elite-intel.ts:87 | common | configuration | System & Bodies | Protocol contract | — |
| src/lib/elite-intel.ts:88 | common | configuration | Exobiology | Protocol contract | — |
| src/lib/elite-intel.ts:91 | common | configuration | Powerplay | Remaining candidate | — |
| src/lib/elite-intel.ts:94 | common | configuration | Fleet Carrier | Remaining candidate | — |
| src/lib/elite-intel.ts:97 | common | configuration | Overview | Protocol contract | — |
| src/lib/elite-intel.ts:98 | common | configuration | Services | Protocol contract | — |
| src/lib/elite-intel.ts:99 | common | configuration | Jump history | Protocol contract | — |
| src/lib/elite-intel.ts:102 | common | configuration | AI Search | Remaining candidate | — |
| src/lib/elite-intel.ts:103 | common | configuration | Market Alerts | Remaining candidate | — |
| src/lib/elite-intel.ts:104 | common | configuration | Galaxy Map | Remaining candidate | — |
| src/lib/elite-intel.ts:107 | common | configuration | Settings | Remaining candidate | — |
| src/lib/elite-intel.ts:109 | common | configuration | Tactical HUD | Protocol contract | — |
| src/lib/elite-intel.ts:826 | common | configuration | The HGE search failed. | Protocol contract | — |
| src/lib/elite-intel.ts:832 | common | configuration | FrameShift could not open the HGE Finder. | Protocol contract | — |
| src/lib/engineer-planner.ts:384 | engineering | error review | Invalid cyclic engineer reference | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:529 | engineering | configuration | &#96;${componentName(module.symbol)} · ${ship.ShipName &#124;&#124; ship.Ship &#124;&#124; shipId} / ${row.Slot} (recorded loadout)&#96; | Remaining candidate | — |
| src/lib/engineer-planner.ts:547 | engineering | configuration | &#96;${componentName(module.symbol)} · stored (recorded)&#96; | Remaining candidate | — |
| src/lib/engineer-planner.ts:558 | engineering | configuration | &#96;${componentName(module.symbol)} · plan ${build.name} / ${slot} (ownership unverified)&#96; | Remaining candidate | — |
| src/lib/engineer-planner.ts:644 | engineering | error review | Saved planner is unreadable. Original data has been preserved. | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:656 | engineering | error review | Unsupported planner data. Original data has been preserved. | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:673 | engineering | error review | Invalid saved goal. Original data has been preserved. | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:679 | engineering | error review | Personal recipe reference is unavailable. | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:695 | engineering | error review | Saved upgrade is incompatible with the bundled catalog. | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:700 | engineering | error review | Invalid saved roll budget. | Diagnostic / user-facing review required | — |
| src/lib/engineer-planner.ts:713 | engineering | error review | Invalid manual check. Original data has been preserved. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:332 | exploration | error review | CSV exceeds 5 MB. Split the route into smaller files. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:352 | exploration | error review | Unexpected quote in CSV. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:363 | exploration | error review | Unexpected text after a quoted CSV field. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:365 | exploration | error review | CSV contains more than 20,000 rows. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:367 | exploration | error review | CSV contains an unterminated quoted field. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:376 | exploration | error review | Missing System Name column. Use a Spansh CSV with System, System Name or Star System. | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:391 | exploration | error review | &#96;Row ${i + 2}: missing or invalid system name.&#96; | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:394 | exploration | error review | &#96;Row ${i + 2}: invalid or incomplete coordinates.&#96; | Diagnostic / user-facing review required | — |
| src/lib/explorer.ts:410 | exploration | error review | CSV contains no route systems. | Diagnostic / user-facing review required | — |
| src/lib/intelligence.ts:68 | common | error review | Select different tradable materials in the same category | Diagnostic / user-facing review required | — |
| src/lib/intelligence.ts:87 | common | error review | Choose 1–1000 materials to receive | Diagnostic / user-facing review required | — |
| src/lib/material-sources.ts:104 | engineering | error review | Invalid personal location | Diagnostic / user-facing review required | — |
| src/lib/material-sources.ts:123 | engineering | error review | Enter a material, system, body, site name and valid coordinates | Diagnostic / user-facing review required | — |
| src/lib/mining-notifications.ts:70 | notifications | configuration | &#96;${count} hotspot${count === 1 ? '' : 's'} across ${rings} ring${rings === 1 ? '' : 's'}. Evidence and reserve status are listed per resource.&#96; | Remaining candidate | — |
| src/lib/navigation-plan.ts:222 | navigation | configuration | Scheduled · departure time unknown | Remaining candidate | — |
| src/lib/operations.ts:412 | common | configuration | OVERHEATING | Remaining candidate | — |
| src/lib/operations.ts:432 | common | configuration | DANGER FLAG | Remaining candidate | — |
| src/lib/powerplay-intelligence.ts:155 | powerplay | configuration | Powerplay system change observed | Remaining candidate | — |
| src/lib/powerplay-intelligence.ts:176 | powerplay | configuration | Powerplay rank updated | Remaining candidate | — |
| src/lib/powerplay.ts:134 | powerplay | configuration | Personal journal observations | Remaining candidate | — |
| src/lib/powerplay.ts:143 | powerplay | configuration | Galaxy-wide intelligence | Remaining candidate | — |
| src/lib/preview-backend.ts:55 | common | error review | Choose a supported language | Diagnostic / user-facing review required | — |
| src/lib/preview-backend.ts:65 | common | error review | Start simulated replay first | Diagnostic / user-facing review required | — |
| src/lib/preview-backend.ts:101 | common | error review | EliteHub queries require the Windows desktop app; journal views remain available. | Diagnostic / user-facing review required | — |
| src/lib/preview-backend.ts:109 | common | error review | EliteHub credentials require the desktop app and a system credential store. | Diagnostic / user-facing review required | — |
| src/lib/preview-backend.ts:113 | common | error review | Canonn lookups require the desktop Preview; local journal evidence is available. | Diagnostic / user-facing review required | — |
| src/lib/preview-backend.ts:167 | common | error review | This feature requires the installed Windows desktop app. Browser preview is simulated. | Diagnostic / user-facing review required | — |
| src/lib/route-knowledge.ts:48 | common | configuration | Known to EDSM | Remaining candidate | — |
| src/lib/route-knowledge.ts:55 | common | configuration | No EDSM record | Remaining candidate | — |
| src/lib/route-knowledge.ts:64 | common | configuration | Checking EDSM… | Remaining candidate | — |
| src/lib/route-knowledge.ts:66 | common | configuration | Checking community records in the background. Discovery status is not yet known. | Remaining candidate | — |
| src/lib/route-knowledge.ts:70 | common | configuration | EDSM unavailable | Remaining candidate | — |
| src/lib/route-knowledge.ts:72 | common | configuration | No current, matching EDSM result is available. This is not evidence of an undiscovered system. | Remaining candidate | — |
| src/lib/route-voice.ts:60 | speech | configuration | No saved carrier or neutron route has that id. | Remaining candidate | — |
| src/lib/routes.ts:17 | common | error review | Use valid coordinates for at most 20 stops | Diagnostic / user-facing review required | — |
| src/lib/ship-build-voice.ts:44 | speech | configuration | No saved build has that id. | Remaining candidate | — |
| src/lib/ship-models.ts:15 | commander | error review | Local model storage is unavailable. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:36 | commander | error review | Could not save the model locally. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:37 | commander | error review | Local model storage was interrupted. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:50 | commander | error review | Choose a GLB or STL file. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:52 | commander | error review | Choose a model smaller than 25 MB. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:63 | commander | error review | This is not a valid GLB 2.0 file. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:65 | commander | error review | The GLB file is incomplete. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:70 | commander | error review | Use a self-contained GLB with embedded textures and buffers. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:73 | commander | error review | Export an uncompressed GLB without required extensions. | Diagnostic / user-facing review required | — |
| src/lib/ship-models.ts:79 | commander | error review | This mesh is too detailed. Use fewer than 400,000 triangles. | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:47 | common | error review | Resolve incomplete imported assignments before exporting SLEF | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:51 | common | error review | &#96;Unknown module ${a.moduleId}&#96; | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:101 | common | error review | Expected 1–50 SLEF loadouts | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:116 | common | error review | Invalid SLEF envelope | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:118 | common | error review | &#96;Unsupported hull: ${journalSymbol(data.Ship)}&#96; | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:136 | common | error review | SLEF modules require Slot and Item | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:139 | common | error review | &#96;Duplicate SLEF slot: ${row.Slot}&#96; | Diagnostic / user-facing review required | — |
| src/lib/slef.ts:196 | common | error review | Invalid SLEF Engineering fields | Diagnostic / user-facing review required | — |
| src/lib/station-services.ts:13 | common | configuration | Repair | L3 terminology | — |
| src/lib/station-services.ts:14 | common | configuration | Refuel | L3 terminology | — |
| src/lib/station-services.ts:15 | common | configuration | Rearm | L3 terminology | — |
| src/lib/station-services.ts:16 | common | configuration | Outfitting | L3 terminology | — |
| src/lib/station-services.ts:17 | common | configuration | Shipyard | L3 terminology | — |
| src/lib/station-services.ts:18 | common | configuration | Commodities Market | L3 terminology | — |
| src/lib/station-services.ts:19 | common | configuration | Mission Board | L3 terminology | — |
| src/lib/station-services.ts:20 | common | configuration | Contacts | L3 terminology | — |
| src/lib/station-services.ts:21 | common | configuration | Universal Cartographics | L3 terminology | — |
| src/lib/station-services.ts:22 | common | configuration | Vista Genomics | L3 terminology | — |
| src/lib/station-services.ts:23 | common | configuration | Interstellar Factors | L3 terminology | — |
| src/lib/station-services.ts:24 | common | configuration | Black Market | L3 terminology | — |
| src/lib/station-services.ts:25 | common | configuration | Search and Rescue | L3 terminology | — |
| src/lib/station-services.ts:26 | common | configuration | Crew Lounge | L3 terminology | — |
| src/lib/station-services.ts:29 | common | configuration | Material Trader — type unknown | L3 terminology | — |
| src/lib/station-services.ts:33 | common | configuration | Technology Broker — type unknown | L3 terminology | — |
| src/lib/surface-client.ts:148 | common | error review | The independent Surface Tracker window is available in the Windows app. Browser replay can preview it below. | Diagnostic / user-facing review required | — |
| src/lib/surface-navigation.ts:92 | navigation | error review | Invalid planetary coordinates | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:118 | navigation | configuration | Select a surface location in Materials | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:123 | navigation | configuration | This source uses Live terrain; select a Legacy location | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:127 | navigation | configuration | Navigation data unavailable — selected Commander is not the active journal profile | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:130 | navigation | configuration | Travel to target system | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:148 | navigation | configuration | Navigation data unavailable | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:154 | navigation | configuration | Travel to target planet | L5 native HUD, layout or scene | — |
| src/lib/surface-navigation.ts:169 | navigation | configuration | Waiting for planetary coordinates | L5 native HUD, layout or scene | — |
| src/lib/system-intelligence.ts:83 | common | configuration | Material Trader | Remaining candidate | — |
| src/lib/system-intelligence.ts:84 | common | configuration | Raw Material Trader | Remaining candidate | — |
| src/lib/system-intelligence.ts:85 | common | configuration | Manufactured Material Trader | Remaining candidate | — |
| src/lib/system-intelligence.ts:86 | common | configuration | Encoded Material Trader | Remaining candidate | — |
| src/lib/system-intelligence.ts:87 | common | configuration | Technology Broker | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:24 | overlay | configuration | Read overlay status | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:25 | overlay | configuration | Explain the current activity | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:26 | overlay | configuration | Read mining intelligence | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:27 | overlay | configuration | Read exobiology intelligence | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:28 | overlay | configuration | Read combat intelligence | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:30 | overlay | configuration | Select or lock a layout | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:35 | overlay | configuration | Select a temporary layout | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:39 | overlay | configuration | Hide the overlay immediately | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:41 | overlay | configuration | Select desktop or VR presentation | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:45 | overlay | configuration | Set overlay opacity | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:47 | overlay | configuration | Set a panel scale or visibility | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:52 | overlay | configuration | Set a notification category | Remaining candidate | — |
| src/lib/tactical-hud/intelligence-actions.ts:57 | overlay | configuration | Change an activity session | Remaining candidate | — |
| src/lib/tactical-hud/live-scene.ts:162 | overlay | configuration | MINING TRIP | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:164 | overlay | configuration | REFINED | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:167 | overlay | configuration | LIMPETS | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:223 | overlay | configuration | SAMPLE CHAIN | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:229 | overlay | configuration | NEAREST SAMPLE | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:234 | overlay | configuration | EST. HEADING | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:244 | overlay | configuration | EXPEDITION | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:248 | overlay | configuration | UNSOLD BASE EST. | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:356 | overlay | configuration | MISSION | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:359 | overlay | configuration | CHECKED COUNT | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:364 | overlay | configuration | EST. PROGRESS | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:378 | overlay | configuration | AWARDS | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:395 | overlay | configuration | SYSTEM | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:414 | overlay | configuration | ATTACK REPORTED | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:418 | overlay | configuration | SHIELDS | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:424 | overlay | configuration | HULL AT REPORT | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/live-scene.ts:425 | overlay | configuration | ADVISORY | L5 native HUD, layout or scene | — |
| src/lib/tactical-hud/paint.ts:338 | overlay | configuration | SUBSYSTEM: Power Plant | Remaining candidate | — |
| src/lib/tactical-hud/paint.ts:339 | overlay | configuration | TARGET HULL | Remaining candidate | — |
| src/lib/tactical-hud/paint.ts:340 | overlay | configuration | TARGET SHIELDS | Remaining candidate | — |
| src/lib/tactical-hud/paint.ts:640 | overlay | error review | HUD artwork requires a 2D canvas | Diagnostic / user-facing review required | — |
| src/lib/tactical-hud/perspective.ts:7 | overlay | error review | Canvas 2D drawing is unavailable | Diagnostic / user-facing review required | — |
| src/lib/tactical-hud/skin.ts:55 | overlay | configuration | Material collected | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:62 | overlay | configuration | Mission update | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:69 | overlay | configuration | Wing invite | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:76 | overlay | configuration | High Grade Emissions detected | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:83 | overlay | configuration | FSD cooldown complete | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:90 | overlay | configuration | Fuel scoop complete | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:115 | overlay | configuration | mail | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:142 | overlay | configuration | PROSPECTOR LIMPET | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:144 | overlay | configuration | SAMPLE LOGGED | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:149 | overlay | configuration | UNDER ATTACK | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:256 | overlay | configuration | REFINED THIS SESSION | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:260 | overlay | configuration | LIMPETS | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:285 | overlay | configuration | SAMPLE-CHAIN HINT | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:286 | overlay | configuration | Next sample: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:290 | overlay | configuration | Vista Genomics (est.) | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:319 | overlay | configuration | TARGET: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:320 | overlay | configuration | MISSION: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:321 | overlay | configuration | FACTION: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:324 | overlay | configuration | DEFENSIVE ADVISORY: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:358 | overlay | configuration | THREAT: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:359 | overlay | configuration | CONTACTS: | Remaining candidate | — |
| src/lib/tactical-hud/skin.ts:360 | overlay | configuration | SIGNATURES: | Remaining candidate | — |
| src/lib/tactical-hud/store.ts:227 | overlay | configuration | &#96;DEMO · ${card.title}&#96; | Remaining candidate | — |
| src/lib/use-exobiology-community.ts:58 | exobiology | configuration | Community-known organism | Remaining candidate | — |
| src/lib/use-exobiology-community.ts:59 | exobiology | configuration | &#96;${name} · Previously reported; observation date unknown. Not confirmed by this Commander.&#96; | Remaining candidate | — |
| src/lib/use-route-knowledge.ts:17 | common | error review | Route check cancelled | Diagnostic / user-facing review required | — |
| src/lib/use-route-knowledge.ts:19 | common | error review | EDSM route checks temporarily paused after an unavailable response | Diagnostic / user-facing review required | — |
| src/lib/use-route-knowledge.ts:24 | common | error review | Route check cancelled | Diagnostic / user-facing review required | — |
| src/lib/voice-commander.ts:12 | speech | configuration | FrameShift has not loaded the journal yet. | Remaining candidate | — |
| src/lib/voice-commander.ts:14 | speech | configuration | FrameShift is showing simulated data. | Remaining candidate | — |
| src/lib/voice-commander.ts:21 | speech | configuration | No commander is loaded in FrameShift. | Remaining candidate | — |
| src/main.tsx:78 | common | error review | index.html has no #root element | Diagnostic / user-facing review required | — |

## Native candidates

| Source | Namespace | Context | English candidate | Disposition | Known key |
| --- | --- | --- | --- | --- |
| src-tauri/src/ai.rs:12 | errors | native error review | Could not remove credential | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:16 | errors | native error review | Could not store credential in system credential storage | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:21 | errors | native error review | No credential | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:121 | errors | native error review | Unsupported configured model | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:123 | errors | native error review | Ask a question of 1–4000 characters | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:127 | errors | native error review | Configure your API key in Settings first | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:135 | errors | native error review | Could not initialize AI connection | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:140 | errors | native error review | OpenAI connection failed or timed out | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:143 | errors | native error review | OpenAI returned HTTP {}. Check model access, API key and account balance. | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:150 | errors | native error review | OpenAI returned an invalid response | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:169 | errors | native error review | The model returned no text answer | Diagnostic / user-facing review required | — |
| src-tauri/src/ai.rs:201 | errors | native error review | AI tool-call limit reached. Narrow your question. | Diagnostic / user-facing review required | — |
| src-tauri/src/alert_rules.rs:84 | notifications | native alert review | Shields restored | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:92 | notifications | native alert review | Shields offline | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:93 | notifications | native alert review | Ship shields lost | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:111 | notifications | native alert review | Hull damage | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:134 | notifications | native alert review | Check your ship | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:141 | notifications | native alert review | Under attack | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:143 | notifications | native alert review | Attack reported against fighter | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:144 | notifications | native alert review | Attack reported against mothership | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:145 | notifications | native alert review | Attack reported against your vehicle | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:146 | notifications | native alert review | Incoming attack reported | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:156 | notifications | native alert review | Submission reported | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:157 | notifications | native alert review | Forced drop reported | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:158 | notifications | native alert review | Interdiction outcome reported | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:166 | notifications | native alert review | Escaped interdiction | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:167 | notifications | native alert review | Escape reported | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:173 | notifications | native alert review | Fighter destroyed | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:174 | notifications | native alert review | Fighter loss reported | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:228 | notifications | native alert review | Asteroid core detected | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:265 | notifications | native alert review | Cargo hold filling | Remaining candidate | — |
| src-tauri/src/alert_rules.rs:272 | notifications | native alert review | Cargo hold full | Remaining candidate | — |
| src-tauri/src/carrier_overlay.rs:25 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:32 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:39 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:87 | overlay | native caption | FrameShift Command — Carrier Companion | Extracted · L5 runtime deferred | overlay:nativeWindows.carrier |
| src-tauri/src/carrier_overlay.rs:140 | errors | native error review | Display unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:155 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:156 | errors | native error review | carrier_overlay_position | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:161 | errors | native error review | Unlock the carrier overlay in Fleet Carrier settings first | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:185 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:186 | errors | native error review | carrier_overlay_position | Diagnostic / user-facing review required | — |
| src-tauri/src/carrier_overlay.rs:191 | errors | native error review | Unknown carrier overlay action | Diagnostic / user-facing review required | — |
| src-tauri/src/combat_intel.rs:256 | errors | native error review | Remove a saved profile before adding another | Diagnostic / user-facing review required | — |
| src-tauri/src/combat_intel.rs:291 | errors | native error review | Enter a valid in-game count for an active combat mission | Diagnostic / user-facing review required | — |
| src-tauri/src/companion_window.rs:44 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/companion_window.rs:105 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/credentials.rs:15 | errors | native error review | System credential storage is unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:186 | errors | native error review | State projection is unreadable: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:211 | errors | native error review | State projection is unreadable: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:398 | errors | native error review | Database migration {version} failed: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:1241 | errors | native error review | ), } } Ok(history) } /// When the commander died, from the explorer history in &#96;explorer_records&#96;. fn recorded_deaths(&self, commander: &str) -&gt; Result&lt;Vec&lt;String&gt;&gt; { let mut statement = self .connection .prepare( | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:1304 | errors | native error review | .into()); } if owner != | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:1307 | errors | native error review | .into()); } let existing: Option&lt;String&gt; = self .connection .query_row( | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:1327 | errors | native error review | .into()); } let count = self .connection .execute( | Diagnostic / user-facing review required | — |
| src-tauri/src/db.rs:1337 | errors | native error review | .into()); } Ok(()) } pub fn set_pref(&self, key: &str, value: &Value) -&gt; Result&lt;()&gt; { self.connection.execute( | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:51 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:55 | errors | native error review | Status lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:85 | errors | native error review | main | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:172 | errors | native error review | Choose an existing journal directory | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:178 | errors | native error review | Watcher lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:182 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:232 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:461 | errors | native error review | Snapshot lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:463 | errors | native error review | Snapshot unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:488 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:492 | errors | native error review | Select a recorded Commander | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:501 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:503 | errors | native error review | Commander not found | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:511 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:528 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:540 | errors | native error review | Preference exceeds size limit | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:543 | errors | native error review | This setting is managed by the app and cannot be changed here | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:545 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:564 | errors | native error review | Invalid Explorer preferences or size limit exceeded | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:567 | errors | native error review | Commander mode changed; save the plan again | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:570 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:572 | errors | native error review | Unknown Explorer Commander | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:578 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:579 | errors | native error review | explorer_workspace:{scope} | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:586 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:603 | errors | native error review | Use a .sqlite backup file | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:607 | errors | native error review | Choose a backup file name | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:611 | errors | native error review | Choose a folder for the backup | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:615 | errors | native error review | The backup folder does not exist | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:617 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:627 | errors | native error review | Backups cannot be written into the game journal directory | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:631 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:639 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:653 | errors | native error review | Replay controls are available only in simulated mode | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:655 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:676 | errors | native error review | Community exobiology lookups are disabled during replay | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:682 | errors | native error review | Enable Canonn read-only lookups in Exobiology settings first | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:696 | errors | native error review | Exobiology system changed; use the current location | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:705 | errors | native error review | Community exobiology intelligence is disabled | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:725 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:746 | errors | native error review | No cached Canonn data; journal evidence remains available | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:751 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:769 | errors | native error review | Canonn refresh throttled; retry shortly | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:775 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:808 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:811 | errors | native error review | DELETE FROM external_cache WHERE provider='Canonn' AND key LIKE 'Canonn:exobiology:%' | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:832 | errors | native error review | Route lookups are disabled during replay | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:838 | errors | native error review | Enable EDSM system lookups in Settings | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:844 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:855 | errors | native error review | No current cached EDSM route report; connect the journal watcher to refresh | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:869 | errors | native error review | EDSM route checks are throttled; retry shortly | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:875 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:912 | errors | native error review | External galaxy lookups are disabled during replay | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:916 | errors | native error review | Enable EDSM system lookups in Settings. This sends the queried system name to EDSM. | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:921 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:943 | errors | native error review | EDSM requests are throttled. Wait two seconds before retrying. | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:949 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:953 | errors | native error review | Galaxy consent or replay state changed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:982 | errors | native error review | External market searches are disabled during replay | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1002 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1028 | errors | native error review | Enable Spansh in Settings or grant EDData consent in Commodities. Only search filters are sent. | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1040 | errors | native error review | Market searches are throttled. Wait two seconds. | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1048 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1052 | errors | native error review | Market consent or replay state changed before provider fallback | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1065 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1069 | errors | native error review | Market consent or replay state changed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1084 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1088 | errors | native error review | Market consent or replay state changed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1112 | errors | native error review | External searches are disabled during simulated replay | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1116 | errors | native error review | Enable Spansh nearby searches in Settings. Only reference system and search filters are shared. | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1121 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1135 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1139 | errors | native error review | Search consent or replay state changed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1161 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1174 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1183 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1221 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1223 | errors | native error review | Enable on-demand AI sharing consent in Settings first | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1227 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1236 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1246 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/desktop.rs:1331 | errors | native error review | Preview requires its isolated application identifier | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:58 | errors | native error review | Invalid exobiology system name | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:65 | errors | native error review | Invalid exobiology system address | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:73 | errors | native error review | Canonn has no body catalogue for this system | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:79 | errors | native error review | Canonn returned a different system address | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:82 | errors | native error review | Canonn returned a different system | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:182 | errors | native error review | Canonn unavailable ({}) | Diagnostic / user-facing review required | — |
| src-tauri/src/exobiology_provider.rs:195 | errors | native error review | Invalid Canonn JSON | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer.rs:222 | errors | native error review | Route with an unexpected shape was ignored | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:154 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:178 | errors | native error review | Invalid notification presentation | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:191 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:226 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:254 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:271 | errors | native error review | Invalid sound identity | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:277 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:419 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:432 | errors | native error review | Overlay lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:477 | errors | native error review | The selected monitor does not contain the game client | Diagnostic / user-facing review required | — |
| src-tauri/src/explorer_overlay.rs:557 | overlay | native caption | FrameShift Command — Discovery Notification | Extracted · L5 runtime deferred | overlay:nativeWindows.discovery |
| src-tauri/src/explorer_records.rs:402 | errors | native error review | A stored route no longer matches its type and was dropped | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_adaptive.rs:485 | errors | native error review | Choose a temporary display layout while the HUD mode is enabled | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1512 | errors | native error review | Enter an expedition name between 1 and 80 characters. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1527 | errors | native error review | Invalid Exobiology preferences. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1533 | errors | native error review | Choose valid Exobiology preferences. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1539 | errors | native error review | Keep up to 50 surface waypoints. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1598 | errors | native error review | This expedition action is unavailable in the current state. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1621 | errors | native error review | Choose a reconciliation outcome. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1629 | errors | native error review | Unknown or unavailable Exobiology action. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1720 | errors | native error review | Choose an available Exobiology replay. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_exobiology.rs:1724 | errors | native error review | Choose an available replay step. | Diagnostic / user-facing review required | — |
| src-tauri/src/hud_telemetry.rs:846 | errors | native error review | Unknown HUD notification action | Diagnostic / user-facing review required | — |
| src-tauri/src/inventory.rs:79 | errors | native error review | Inventory record with an unexpected shape was ignored | Diagnostic / user-facing review required | — |
| src-tauri/src/journal.rs:84 | errors | native error review | .into(), ); } let mut files = Vec::new(); for entry in fs::read_dir(dir).map_err(&#124;e&#124; e.to_string())? { let entry = entry.map_err(&#124;e&#124; e.to_string())?; let name = entry.file_name().to_string_lossy().to_string(); if name.starts_with( | Diagnostic / user-facing review required | — |
| src-tauri/src/localization_desktop.rs:97 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:40 | errors | native error review | Invalid market filters | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:43 | errors | native error review | Choose a commodity from the catalog | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:208 | errors | native error review | Invalid provider URL | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:211 | errors | native error review | commodity | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:211 | errors | native error review | name | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:239 | errors | native error review | {provider} returned HTTP {} | Diagnostic / user-facing review required | — |
| src-tauri/src/markets.rs:249 | errors | native error review | Invalid market JSON | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:142 | errors | native error review | Invalid mining profile name, version or settings. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:154 | errors | native error review | Mineral thresholds must be unique and ordered between 0 and 100. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1669 | errors | native error review | Profile exceeds 16 KiB. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1672 | errors | native error review | Expected a version 1 mining profile. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1675 | errors | native error review | Invalid mining profile. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1681 | errors | native error review | A profile with this ID already exists. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1684 | errors | native error review | Keep up to 32 mining profiles. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1701 | errors | native error review | Unknown mining profile. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1705 | errors | native error review | Built-in profiles can be restored to their defaults. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1734 | errors | native error review | That control is unavailable for this trip state or ship. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1745 | errors | native error review | Unknown or unavailable mining action. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1883 | errors | native error review | Choose an available mining replay. | Diagnostic / user-facing review required | — |
| src-tauri/src/mining_intel.rs:1887 | errors | native error review | Choose a valid mining replay event. | Diagnostic / user-facing review required | — |
| src-tauri/src/missions.rs:97 | errors | native error review | Mission record with an unexpected shape was ignored | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:337 | errors | native error review | Navigation value is outside its supported range | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:351 | errors | native error review | Fuel, cargo or range value is invalid | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:358 | errors | native error review | Navigation input exceeds limit | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:365 | errors | native error review | Unknown navigation notification type | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:377 | errors | native error review | Invalid route identity, kind, source or detail level | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:380 | errors | native error review | Routes need 2–2,000 systems including the origin | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:383 | errors | native error review | Carrier plans must list every planned jump | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:386 | errors | native error review | Route evidence exceeds limit | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:392 | errors | native error review | Carrier range must be at most 500 LY; actual feasibility still needs fuel/load/permit checks | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:397 | errors | native error review | Invalid jump range | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:405 | errors | native error review | Invalid waypoint system or numeric address | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:410 | errors | native error review | Invalid galaxy coordinates | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:414 | errors | native error review | Invalid leg distance or supplied fuel estimate | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:418 | errors | native error review | Invalid supplied jump count | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:424 | errors | native error review | Fuel estimates require a named source/basis and timestamp | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:547 | errors | native error review | Invalid navigation settings | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:552 | errors | native error review | Invalid route JSON | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:555 | errors | native error review | Keep at most 20 saved routes; export or delete an older route | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:566 | errors | native error review | Keep at most 10,000 waypoints across saved routes; export older plans first | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:571 | errors | native error review | Pause the active route before replacing it | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:600 | errors | native error review | A carrier leg exceeds its configured range. Correct the plan first | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:606 | errors | native error review | Review the imported plan's range, fuel, permits and escape feasibility before activating it | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:612 | errors | native error review | This plan belongs to another carrier | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:622 | errors | native error review | Switch to the plan's ship or duplicate it for the current ship | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:698 | errors | native error review | Enter a route name up to 120 characters | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:709 | errors | native error review | Cancel or pause this route first | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:725 | errors | native error review | Sparse neutron waypoints cannot be safely reversed. Replot externally | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:784 | errors | native error review | Waypoint index is outside the route | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation.rs:822 | errors | native error review | Unknown navigation action | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:21 | errors | native error review | Navigation input exceeds 2 MB | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:28 | errors | native error review | Profile mode changed; retry | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:34 | errors | native error review | Database unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:60 | errors | native error review | Unknown planner | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:80 | errors | native error review | Could not open browser with xdg-open: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:92 | errors | native error review | System address does not match the request | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:109 | errors | native error review | Network lookup is disabled in replay | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:112 | errors | native error review | Database unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:120 | errors | native error review | Enable Spansh consent and Navigation network access first | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:136 | errors | native error review | A valid numeric system address and request ID are required | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:144 | errors | native error review | Database unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:169 | errors | native error review | Lookup registry unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:171 | errors | native error review | Another lookup is busy; cancel or wait | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:195 | errors | native error review | Lookup registry unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:197 | errors | native error review | Lookup cancelled | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:199 | errors | native error review | Database unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:215 | errors | native error review | Lookup registry unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:216 | errors | native error review | {commander_id}:{request_id} | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:236 | errors | native error review | Spansh returned HTTP {status} | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_desktop.rs:245 | errors | native error review | Invalid system JSON | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_hotkeys.rs:86 | errors | native error review | Navigation shortcut thread unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_hotkeys.rs:98 | errors | native error review | Could not configure Navigation shortcuts | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_hotkeys.rs:123 | errors | native error review | Clipboard allocation failed | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_hotkeys.rs:128 | errors | native error review | Clipboard buffer unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_hotkeys.rs:134 | errors | native error review | Clipboard is busy; try again | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_hotkeys.rs:140 | errors | native error review | Clipboard copy failed | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:43 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:52 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:59 | errors | native error review | Database unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:120 | overlay | native caption | FrameShift — Navigation guidance | Extracted · L5 runtime deferred | overlay:nativeWindows.navigation |
| src-tauri/src/navigation_overlay.rs:178 | errors | native error review | Use Ctrl+Alt plus one uppercase letter or digit for each shortcut | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:182 | errors | native error review | Choose different hide/show and copy shortcuts | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:199 | errors | native error review | Unlock Navigation HUD first | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:214 | errors | native error review | Preferences unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:215 | errors | native error review | navigation_overlay_position | Diagnostic / user-facing review required | — |
| src-tauri/src/navigation_overlay.rs:248 | errors | native error review | Unknown Navigation HUD action | Diagnostic / user-facing review required | — |
| src-tauri/src/operations_desktop.rs:17 | errors | native error review | Unknown operations action | Diagnostic / user-facing review required | — |
| src-tauri/src/operations_desktop.rs:21 | errors | native error review | Commander mode changed; retry in the selected profile | Diagnostic / user-facing review required | — |
| src-tauri/src/operations_desktop.rs:24 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/operations_desktop.rs:33 | errors | native error review | Preferences exceed limit | Diagnostic / user-facing review required | — |
| src-tauri/src/operations_desktop.rs:36 | errors | native error review | Invalid cockpit preferences | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:37 | errors | native error review | Invalid Powerplay history filters | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:40 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:42 | errors | native error review | Select a recorded Commander | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:65 | errors | native error review | Invalid Powerplay workspace | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:68 | errors | native error review | Profile mode changed; save again | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:72 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:74 | errors | native error review | Unknown Commander | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:84 | errors | native error review | Target notes or target limit exceeded | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:89 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_desktop.rs:90 | errors | native error review | powerplay_workspace:{scope} | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:25 | errors | native error review | Invalid EliteHub key | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:31 | errors | native error review | Could not remove EliteHub key | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:36 | errors | native error review | Could not store EliteHub key | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:41 | errors | native error review | EliteHub community queries are disabled in replay | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:45 | errors | native error review | Enable Powerplay Intelligence and community data in Settings first | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:51 | errors | native error review | Commander changed; request discarded | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:59 | errors | native error review | Current system changed; request discarded | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:62 | errors | native error review | EliteHub supplies the live galaxy, not Legacy Powerplay | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:105 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:133 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:165 | errors | native error review | Request lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:167 | errors | native error review | Identical EliteHub search already in progress | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:174 | errors | native error review | Could not read EliteHub credential | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:177 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:185 | errors | native error review | Powerplay cache was cleared; request discarded | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_intelligence_desktop.rs:218 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:30 | errors | native error review | Invalid Powerplay search parameters | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:126 | errors | native error review | EliteHub GraphQL error; query/schema or usage allowance rejected. Cached observations remain available. | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:148 | errors | native error review | EliteHub is offline or timed out | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:183 | errors | native error review | Invalid EliteHub JSON response | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:197 | errors | native error review | HTTP client unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:208 | errors | native error review | EliteHub Power list schema changed | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:215 | errors | native error review | EliteHub has no exact match for this system name. Use its full recorded name. | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:223 | errors | native error review | EliteHub returned a different reference system; response discarded | Diagnostic / user-facing review required | — |
| src-tauri/src/powerplay_provider.rs:246 | errors | native error review | EliteHub returned a different exact system; response discarded | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:88 | errors | native error review | Pre-engineered rewards are not verified station outfitting stock | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:127 | errors | native error review | No verified outfitting identity for this module | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:135 | errors | native error review | Choose a radius of 100, 250, 500, 1,000 or 5,000 LY | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:153 | errors | native error review | Invalid reference system or search page | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:178 | errors | native error review | Unknown trader category | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:222 | errors | native error review | Unsupported faction state | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:228 | errors | native error review | Unsupported faction allegiance | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:250 | errors | native error review | No indexed ring hotspot for this commodity; use ring candidates | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:277 | errors | native error review | This material has no indexed planetary composition search | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:290 | errors | native error review | Unsupported Spansh query | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:332 | errors | native error review | Unsupported service or landing-pad filter | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:342 | errors | native error review | Invalid system filters | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:359 | errors | native error review | Security search is supported in Systems mode only | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:364 | errors | native error review | Invalid system Power filter | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:378 | errors | native error review | Permit search is supported in Systems mode only | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:384 | errors | native error review | Faction-state search is supported in Systems mode only | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:413 | errors | native error review | Trader subtype search requires Stations & Services mode | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:451 | errors | native error review | State does not match this HGE rule | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:489 | errors | native error review | Unrecognized Spansh response; no observations inferred | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:506 | errors | native error review | Unsorted HGE results; nearest candidate cannot be established | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:520 | errors | native error review | Unrecognized outfitting response; nearest seller cannot be established | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:695 | errors | native error review | Invalid Spansh response | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:721 | errors | native error review | Unsupported EDSM query | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:736 | errors | native error review | Provider returned unknown, unavailable or unrecognized data | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:742 | errors | native error review | Choose a radius from 1 to 100 LY | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:748 | errors | native error review | Enter a valid system name | Diagnostic / user-facing review required | — |
| src-tauri/src/providers.rs:791 | errors | native error review | Invalid EDSM response | Diagnostic / user-facing review required | — |
| src-tauri/src/renderer_recovery.rs:93 | overlay | native caption | FrameShift Command — renderer stopped; close and reopen the app | Extracted · L5 runtime deferred | errors:native.renderingStopped |
| src-tauri/src/route_knowledge.rs:32 | errors | native error review | Choose between one and 50 valid route system names | Diagnostic / user-facing review required | — |
| src-tauri/src/route_knowledge.rs:58 | errors | native error review | Unrecognized EDSM route response | Diagnostic / user-facing review required | — |
| src-tauri/src/route_knowledge.rs:86 | errors | native error review | EDSM route lookup could not be reached | Diagnostic / user-facing review required | — |
| src-tauri/src/route_knowledge.rs:88 | errors | native error review | EDSM route lookup is unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/route_knowledge.rs:97 | errors | native error review | Invalid EDSM route response | Diagnostic / user-facing review required | — |
| src-tauri/src/ships.rs:287 | errors | native error review | Ship record with an unexpected shape was ignored | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_local.rs:89 | errors | native error review | Supertonic voice pack unavailable. | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_local.rs:95 | errors | native error review | Supertonic runtime failed integrity verification. | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_local.rs:160 | errors | native error review | Supertonic startup failed: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_local.rs:256 | errors | native error review | Invalid speech audio | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_local.rs:263 | errors | native error review | Supertonic returned unsupported audio | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_local.rs:288 | errors | native error review | Supertonic returned unsupported audio | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_player.rs:65 | errors | native error review | Could not start {program}: {error} | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_player.rs:68 | errors | native error review | No audio player found. Install PipeWire (pw-play), PulseAudio (paplay) or ALSA (aplay). | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_player.rs:86 | errors | native error review | Voice {voice} is not available. Install the Supertonic voices in the Voice Library. | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_player.rs:101 | errors | native error review | Audio playback failed ({status}) | Diagnostic / user-facing review required | — |
| src-tauri/src/speech_windows.rs:130 | errors | native error review | Windows speech playback: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/state.rs:219 | errors | native error review | A stored record no longer matches its type and was dropped | Diagnostic / user-facing review required | — |
| src-tauri/src/state.rs:234 | errors | native error review | A stored record no longer matches its type and was dropped | Diagnostic / user-facing review required | — |
| src-tauri/src/state.rs:623 | errors | native error review | Record with an unexpected shape was ignored | Diagnostic / user-facing review required | — |
| src-tauri/src/state.rs:1072 | errors | native error review | Stored module with an unexpected shape was ignored | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:10 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:13 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:33 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:38 | errors | native error review | Status lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:42 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:65 | errors | native error review | Profile mode changed; select the species again | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:69 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:79 | errors | native error review | Select a journal-recorded organism first | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:82 | errors | native error review | Preferences lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:104 | errors | native error review | Profile mode changed; select the location again | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:108 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:110 | errors | native error review | Select an imported Commander first | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:119 | errors | native error review | Invalid target identity | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:127 | errors | native error review | Invalid surface coordinates | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:131 | errors | native error review | Target exceeds size limit | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:135 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:157 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:209 | errors | native error review | Unknown window action | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:219 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/surface.rs:244 | overlay | native caption | FrameShift Command — Exobiology Tracker | Extracted · L5 runtime deferred | overlay:nativeWindows.exobiology |
| src-tauri/src/surface.rs:246 | overlay | native caption | FrameShift Command — Surface Tracker | Extracted · L5 runtime deferred | overlay:nativeWindows.surface |
| src-tauri/src/tactical_hud.rs:299 | errors | native error review | Invalid Tactical HUD mode, monitor or visibility state | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud.rs:308 | errors | native error review | Invalid Tactical HUD shortcut | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud.rs:318 | errors | native error review | Invalid Tactical HUD provider or scene size | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud.rs:349 | errors | native error review | Invalid or obstructive Tactical HUD card | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud.rs:464 | errors | native error review | Tactical HUD message too large | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:181 | errors | native error review | Tactical HUD state unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:260 | errors | native error review | main | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:260 | errors | native error review | tactical-hud-production | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:302 | errors | native error review | Could not save Tactical HUD activity history | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:401 | errors | native error review | Unsupported desktop | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:409 | errors | native error review | Could not start the Tactical HUD runtime. Check the bundled binary and platform dependencies. | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:480 | errors | native error review | Renderer IPC disconnected | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:485 | errors | native error review | Incompatible renderer IPC version | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:520 | errors | native error review | Unexpected IPC acknowledgement | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:524 | errors | native error review | Renderer rejected a frame or returned an invalid acknowledgement | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:537 | errors | native error review | Invalid renderer status | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:541 | errors | native error review | Invalid renderer window state | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:546 | errors | native error review | Invalid renderer game session | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:557 | errors | native error review | Invalid present count | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:559 | errors | native error review | Invalid renderer memory | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:566 | errors | native error review | Invalid renderer IPC message | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:576 | errors | native error review | Renderer heartbeat or frame acknowledgement timed out | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:581 | errors | native error review | Could not monitor Tactical HUD renderer | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:584 | errors | native error review | Renderer exited unexpectedly | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:611 | errors | native error review | Tactical HUD settings are unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:692 | errors | native error review | Renderer IPC is blocked | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:940 | errors | native error review | Tactical HUD state unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:981 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:998 | errors | native error review | Commander mode changed; retry in the selected profile | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1001 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1012 | errors | native error review | Commander changed; reload Combat Intelligence | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1040 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1067 | errors | native error review | Choose a live Commander to edit mining intelligence. | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1069 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1077 | errors | native error review | The active Commander changed. Refresh the mining inspector and retry. | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1120 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1146 | errors | native error review | Choose a live Commander. | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1148 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1156 | errors | native error review | The active Commander changed. Refresh the inspector and retry. | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1252 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1289 | errors | native error review | Enable the experimental Tactical HUD before starting it | Diagnostic / user-facing review required | — |
| src-tauri/src/tactical_hud_desktop.rs:1313 | errors | native error review | Unknown Tactical HUD action | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:176 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:342 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:378 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:381 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:394 | errors | native error review | Announcement event is too large | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:398 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:521 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:533 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:553 | errors | native error review | Sample text must contain 1–350 plain text characters | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:558 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:564 | errors | native error review | Sample voice is unavailable | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:576 | errors | native error review | Unknown voice profile | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:584 | errors | native error review | Speech lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:586 | errors | native error review | Announcements are unavailable in the selected speech language | Diagnostic / user-facing review required | — |
| src-tauri/src/voice.rs:589 | errors | native error review | Install or verify Supertonic in the voice library | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_core.rs:316 | errors | native error review | The Supertonic voice pack is unavailable and Windows fallback is disabled | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_core.rs:322 | errors | native error review | Selected audio output is unavailable. Select an available output in Voice Announcements. | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:167 | errors | native error review | Voice library lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:188 | errors | native error review | Select an absolute local storage path | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:196 | errors | native error review | Voice storage cannot contain junctions or symbolic links | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:200 | errors | native error review | Voice storage cannot contain symbolic links | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:206 | errors | native error review | Use a local disk for voice storage | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:216 | errors | native error review | This folder is not owned by the voice library. Choose another folder. | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:223 | errors | native error review | Voice storage has not been created | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:244 | errors | native error review | Voice verification cancelled | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:249 | errors | native error review | Voice pack is missing or corrupt: {}. Reinstall the pack. | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:268 | errors | native error review | Voice installation cancelled | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:273 | errors | native error review | Unsafe path in voice archive | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:280 | errors | native error review | Links and special files are not allowed in voice archives | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:287 | errors | native error review | Invalid or duplicate voice asset | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:300 | errors | native error review | Extracted voice file failed integrity verification | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:317 | errors | native error review | Unknown bundled voice asset {} | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:324 | errors | native error review | Bundled voice styles failed integrity verification | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:366 | errors | native error review | Voice installation cancelled | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:371 | errors | native error review | Voice download failed: {e} | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:395 | errors | native error review | Voice download exceeded its manifest size | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:402 | errors | native error review | Downloaded voice archive failed SHA-256 verification | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:411 | errors | native error review | Remove the existing unused pack before reinstalling | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:415 | errors | native error review | Select both original runtime and model archives | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:445 | errors | native error review | Imported archive is not the trusted pinned pack (SHA-256 mismatch) | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:459 | errors | native error review | Voice installation cancelled | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:467 | errors | native error review | Imported archive exceeded its manifest size | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:475 | errors | native error review | Imported archive is not the trusted pinned pack (SHA-256 mismatch) | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:492 | errors | native error review | Voice installation cancelled | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:533 | errors | native error review | The Kokoro pack contains links or special files | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:545 | errors | native error review | The Kokoro pack contains files FrameShift did not install | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library.rs:573 | errors | native error review | Pack contains user-managed files; remove or move those manually first | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:11 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:44 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:59 | errors | native error review | Voice library lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:61 | errors | native error review | Wait for or cancel the current pack operation | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:94 | errors | native error review | Voice library lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:96 | errors | native error review | A voice pack operation is already running | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:122 | errors | native error review | Database lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:123 | errors | native error review | voice_announcements_v1 | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:132 | errors | native error review | Assign other voices to all categories before removing this pack | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:141 | errors | native error review | Voice library lock failed | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:143 | errors | native error review | A voice pack operation is already running | Diagnostic / user-facing review required | — |
| src-tauri/src/voice_library_desktop.rs:159 | errors | native error review | Unknown library action | Diagnostic / user-facing review required | — |
| native/tactical-hud/main.cpp:183 | errors | native error review | ERROR\t2\t | Diagnostic / user-facing review required | — |
| native/tactical-hud/main.cpp:353 | errors | native error review | ERROR\t2\tRenderer lost the composition surface | Extracted · L5 runtime deferred | errors:native.hudCompositionLost |

L3 owns official terminology mappings. L5 owns native captions, scene and overlay language, display adaptation and any native notification integrations. L6 owns multilingual speech, normalization and related listening acceptance. The audit leaves unrelated technical diagnostics and external contracts identifiable for L8 enforcement.
