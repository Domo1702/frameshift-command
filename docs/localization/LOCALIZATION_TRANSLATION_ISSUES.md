# Localization translation issues

## Phase L8

The strict resource checks found zero catalogue defects. `npm run i18n:hardcoded -- --details` reports 290 frontend and 480 native candidates against the current tree. The six baseline JSX occurrences have exact paths, text and reasons in `scripts/i18n-hardcoded-baseline.json`. Review the three untranslated fragments as entire phrases so order and plurals can be preserved. Continue reviewing legacy event payloads, recovery messages and data-owned game names through their source boundaries. [Tooling](LOCALIZATION_TRANSLATION_TOOLING.md)

## L5 runtime exceptions

| Surface or source | Remaining copy or verification | Current behavior |
| --- | --- | --- |
| Surface and biological trackers | `SamplingCompass` guidance strings and complete compact-layout acceptance | Source guidance and retained telemetry layout |
| Navigation overlay | Schedule label, native warning detail and legacy event bodies | Original wording when a source carries no descriptor |
| Fleet Carrier | Captured operation/provider status and translated-card fit across display modes | Existing source and WebView labels |
| Tactical HUD live | Free-form context, advisory, legal/rank and atmospheric fields, and non-migrated HUD notice bodies | Source wording with localized surrounding labels |
| Tactical HUD editor and demo | Non-migrated scenario text, example details, diagnostics and graphics-only labels | Existing synthetic or diagnostic output |
| Discovery history | Legacy records and unknown descriptor versions or keys | Original title and body, with the old typed hull detail where present |
| Operational alert detail | Cargo quantities and composition detail from the legacy projection | Existing source values and localized title where available |
| Powerplay | System-change detail and legacy source labels | Original driver detail and localized known titles |
| Windows renderer recovery | App-owned fatal recovery caption | English |
| Linux native and VR | GLX/XWayland, headset, DPI, focus and font appearance | Pending platform acceptance |
| All five translations | Native-speaker review, waived by the user on 2026-12-09; the translations ship available and the Language setting asks for reports | Current wording, fixed as commanders report problems; established English fallback |

## L4 review and source audit

The bundled resources have zero missing or invalid semantic messages and zero flagged English carryovers. The items below track linguistic and runtime acceptance independently of that structural check.

| Locale or surface | Priority | Context and fallback | Review or correction |
| --- | --- | --- | --- |
| de-DE | High for critical alerts | Desktop and HUD drafts, Preview only | Confirm German case, compound names, alert wording and expansion in narrow views |
| fr-FR | High for critical alerts | Desktop and material trade drafts, Preview only | Review gender, punctuation and context for dynamic names and counts |
| es-ES | High for critical alerts | Desktop and notification drafts, Preview only | Verify Spain-specific terminology and idiom across the retained drafts |
| ru-RU | High for critical alerts | Cyrillic desktop and count examples, Preview only | Verify declension around game names, font coverage and abbreviated labels |
| pt-BR | High for critical alerts | Desktop and speech drafts, Preview only | Check Brazilian phrasing across all feature namespaces and explicit zero forms |
| All locales | High | Native HUD, notification and overlay paths can show existing English or captured legacy wording | L5 integrates each deferred runtime boundary with stable IDs and expiry |
| All locales | High | Live speech uses all six catalogues. Native-speaker review and pronunciation acceptance remain open. | Review the [L6 evidence and remaining work](LOCALIZATION_PHASE_L6_REPORT.md) |
| Game terminology | Medium | Missing or unverified game labels use the L3 English and journal fallback policy | Resolve using authorized upstream reference and observed local labels |
| Linux | High for platform acceptance | Browser-only platform simulation and portable resource tests | Exercise real WebKitGTK, locale detection, minimum widths, Cyrillic and packaging on Linux |
| Windows installer | High for release acceptance | Packaged Preview executable and bundle metadata, with installation separate | Test install, update and uninstall in an isolated profile |

## Residual source audit

The scanner reported 317 frontend and 474 native strings for review. These are candidates rather than untranslated runtime messages. They include data fields, protocol values, diagnostics, optional display paths and already reviewed exclusions. Use the existing L2 inventory for their earlier dispositions. The native rows overlap L5 rendering and L6 speech verification.

[L2 residual string report](LOCALIZATION_HARDCODED_STRING_REPORT.md) · [L3 native scope and terminology coverage](LOCALIZATION_TERMINOLOGY_COVERAGE.md)

Run npm run localization:audit -- --details for the full current inventory. The frontend candidates are indexed below by module and source location. For a confirmed localization issue, record its semantic key, locale, actual runtime behavior, fallback and assigned phase using the review workflow.

| Namespace | Source candidate | Classification |
| --- | --- | --- |
| navigation | [src/App.tsx · 118](../../src/App.tsx#L118) | configuration |
| notifications | [src/components/ArrivalAlerts.tsx · 52](../../src/components/ArrivalAlerts.tsx#L52) | error review |
| notifications | [src/components/ArrivalAlerts.tsx · 90](../../src/components/ArrivalAlerts.tsx#L90) | configuration |
| notifications | [src/components/ArrivalAlerts.tsx · 91](../../src/components/ArrivalAlerts.tsx#L91) | configuration |
| notifications | [src/components/ArrivalAlerts.tsx · 116](../../src/components/ArrivalAlerts.tsx#L116) | configuration |
| combat | [src/components/CombatPanelLayout.tsx · 68](../../src/components/CombatPanelLayout.tsx#L68) | feedback |
| combat | [src/components/CombatPanelLayout.tsx · 130](../../src/components/CombatPanelLayout.tsx#L130) | feedback |
| trade | [src/components/Commodities.tsx · 330](../../src/components/Commodities.tsx#L330) | feedback |
| trade | [src/components/Commodities.tsx · 346](../../src/components/Commodities.tsx#L346) | feedback |
| trade | [src/components/Commodities.tsx · 352](../../src/components/Commodities.tsx#L352) | feedback |
| trade | [src/components/Commodities.tsx · 360](../../src/components/Commodities.tsx#L360) | feedback |
| trade | [src/components/Commodities.tsx · 366](../../src/components/Commodities.tsx#L366) | feedback |
| trade | [src/components/Commodities.tsx · 783](../../src/components/Commodities.tsx#L783) | feedback |
| trade | [src/components/Commodities.tsx · 805](../../src/components/Commodities.tsx#L805) | feedback |
| dashboard | [src/components/ConsoleArtworkStatus.tsx · 18](../../src/components/ConsoleArtworkStatus.tsx#L18) | feedback |
| dashboard | [src/components/DockedLocation.tsx · 196](../../src/components/DockedLocation.tsx#L196) | configuration |
| exploration | [src/components/ExplorerOperations.tsx · 98](../../src/components/ExplorerOperations.tsx#L98) | feedback |
| exploration | [src/components/ExplorerOperations.tsx · 103](../../src/components/ExplorerOperations.tsx#L103) | feedback |
| trade | [src/components/FleetCarrier.tsx · 336](../../src/components/FleetCarrier.tsx#L336) | JSX text |
| exploration | [src/components/HgeOperations.tsx · 226](../../src/components/HgeOperations.tsx#L226) | configuration |
| exploration | [src/components/HgeOperations.tsx · 235](../../src/components/HgeOperations.tsx#L235) | configuration |
| trade | [src/components/MarketResults.tsx · 30](../../src/components/MarketResults.tsx#L30) | feedback |
| trade | [src/components/MarketResults.tsx · 31](../../src/components/MarketResults.tsx#L31) | feedback |
| engineering | [src/components/MaterialDetails.tsx · 80](../../src/components/MaterialDetails.tsx#L80) | error review |
| engineering | [src/components/MaterialDetails.tsx · 120](../../src/components/MaterialDetails.tsx#L120) | feedback |
| engineering | [src/components/MaterialDetails.tsx · 123](../../src/components/MaterialDetails.tsx#L123) | feedback |
| engineering | [src/components/MaterialDetails.tsx · 154](../../src/components/MaterialDetails.tsx#L154) | error review |
| engineering | [src/components/MaterialDetails.tsx · 173](../../src/components/MaterialDetails.tsx#L173) | feedback |
| engineering | [src/components/MaterialDetails.tsx · 508](../../src/components/MaterialDetails.tsx#L508) | JSX text |
| engineering | [src/components/MaterialDetails.tsx · 630](../../src/components/MaterialDetails.tsx#L630) | feedback |
| mining | [src/components/MiningEstimates.tsx · 53](../../src/components/MiningEstimates.tsx#L53) | feedback |
| mining | [src/components/MiningEstimates.tsx · 113](../../src/components/MiningEstimates.tsx#L113) | feedback |
| mining | [src/components/MiningEstimates.tsx · 131](../../src/components/MiningEstimates.tsx#L131) | feedback |
| mining | [src/components/MiningEstimates.tsx · 140](../../src/components/MiningEstimates.tsx#L140) | feedback |
| mining | [src/components/MiningEstimates.tsx · 161](../../src/components/MiningEstimates.tsx#L161) | feedback |
| mining | [src/components/MiningOperations.tsx · 917](../../src/components/MiningOperations.tsx#L917) | feedback |
| mining | [src/components/MiningOperations.tsx · 919](../../src/components/MiningOperations.tsx#L919) | feedback |
| navigation | [src/components/MissionRoute.tsx · 67](../../src/components/MissionRoute.tsx#L67) | error review |
| navigation | [src/components/NavigationRuntime.tsx · 92](../../src/components/NavigationRuntime.tsx#L92) | configuration |
| navigation | [src/components/NavigationRuntime.tsx · 109](../../src/components/NavigationRuntime.tsx#L109) | configuration |
| navigation | [src/components/NavigationRuntime.tsx · 110](../../src/components/NavigationRuntime.tsx#L110) | configuration |
| navigation | [src/components/NavigationWorkspace.tsx · 124](../../src/components/NavigationWorkspace.tsx#L124) | feedback |
| navigation | [src/components/NavigationWorkspace.tsx · 127](../../src/components/NavigationWorkspace.tsx#L127) | feedback |
| navigation | [src/components/NavigationWorkspace.tsx · 170](../../src/components/NavigationWorkspace.tsx#L170) | feedback |
| navigation | [src/components/NavigationWorkspace.tsx · 171](../../src/components/NavigationWorkspace.tsx#L171) | feedback |
| navigation | [src/components/NavigationWorkspace.tsx · 299](../../src/components/NavigationWorkspace.tsx#L299) | JSX text |
| notifications | [src/components/Notifications.tsx · 1093](../../src/components/Notifications.tsx#L1093) | feedback |
| notifications | [src/components/Notifications.tsx · 1098](../../src/components/Notifications.tsx#L1098) | configuration |
| notifications | [src/components/Notifications.tsx · 1100](../../src/components/Notifications.tsx#L1100) | configuration |
| notifications | [src/components/Notifications.tsx · 1115](../../src/components/Notifications.tsx#L1115) | feedback |
| notifications | [src/components/Notifications.tsx · 1120](../../src/components/Notifications.tsx#L1120) | configuration |
| notifications | [src/components/Notifications.tsx · 1121](../../src/components/Notifications.tsx#L1121) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 964](../../src/components/OperationsCockpit.tsx#L964) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 1045](../../src/components/OperationsCockpit.tsx#L1045) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 1050](../../src/components/OperationsCockpit.tsx#L1050) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 1065](../../src/components/OperationsCockpit.tsx#L1065) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 1074](../../src/components/OperationsCockpit.tsx#L1074) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 1083](../../src/components/OperationsCockpit.tsx#L1083) | configuration |
| combat | [src/components/OperationsCockpit.tsx · 1232](../../src/components/OperationsCockpit.tsx#L1232) | feedback |
| combat | [src/components/OperationsCockpit.tsx · 1249](../../src/components/OperationsCockpit.tsx#L1249) | feedback |
| combat | [src/components/OperationsCockpit.tsx · 1260](../../src/components/OperationsCockpit.tsx#L1260) | feedback |
| powerplay | [src/components/PowerplayOperations.tsx · 458](../../src/components/PowerplayOperations.tsx#L458) | JSX text |
| settings | [src/components/Settings.tsx · 597](../../src/components/Settings.tsx#L597) | configuration |
| settings | [src/components/Settings.tsx · 603](../../src/components/Settings.tsx#L603) | feedback |
| commander | [src/components/ShipBuilder.tsx · 132](../../src/components/ShipBuilder.tsx#L132) | feedback |
| commander | [src/components/ShipBuilder.tsx · 175](../../src/components/ShipBuilder.tsx#L175) | feedback |
| commander | [src/components/ShipBuilder.tsx · 289](../../src/components/ShipBuilder.tsx#L289) | feedback |
| commander | [src/components/ShipBuilder.tsx · 382](../../src/components/ShipBuilder.tsx#L382) | feedback |
| commander | [src/components/ShipBuilder.tsx · 406](../../src/components/ShipBuilder.tsx#L406) | feedback |
| commander | [src/components/ShipModelCanvas.tsx · 198](../../src/components/ShipModelCanvas.tsx#L198) | error review |
| commander | [src/components/ShipModelCanvas.tsx · 204](../../src/components/ShipModelCanvas.tsx#L204) | error review |
| commander | [src/components/ShipVisual.tsx · 52](../../src/components/ShipVisual.tsx#L52) | feedback |
| commander | [src/components/ShipVisual.tsx · 64](../../src/components/ShipVisual.tsx#L64) | feedback |
| commander | [src/components/ShipVisual.tsx · 65](../../src/components/ShipVisual.tsx#L65) | feedback |
| commander | [src/components/ShipVisual.tsx · 80](../../src/components/ShipVisual.tsx#L80) | feedback |
| commander | [src/components/ShipVisual.tsx · 94](../../src/components/ShipVisual.tsx#L94) | feedback |
| commander | [src/components/ShipVisual.tsx · 96](../../src/components/ShipVisual.tsx#L96) | feedback |
| exploration | [src/components/SystemSearch.tsx · 637](../../src/components/SystemSearch.tsx#L637) | feedback |
| exploration | [src/components/SystemSearch.tsx · 1419](../../src/components/SystemSearch.tsx#L1419) | feedback |
| settings | [src/components/explorer/ExobiologySettings.tsx · 70](../../src/components/explorer/ExobiologySettings.tsx#L70) | feedback |
| exploration | [src/components/explorer/ExplorerEarningsStrip.tsx · 25](../../src/components/explorer/ExplorerEarningsStrip.tsx#L25) | configuration |
| exploration | [src/components/explorer/ExplorerEarningsStrip.tsx · 34](../../src/components/explorer/ExplorerEarningsStrip.tsx#L34) | configuration |
| exploration | [src/components/explorer/ExplorerRoute.tsx · 64](../../src/components/explorer/ExplorerRoute.tsx#L64) | error review |
| exploration | [src/components/explorer/ExplorerSimpleOverview.tsx · 414](../../src/components/explorer/ExplorerSimpleOverview.tsx#L414) | presentation property |
| powerplay | [src/components/powerplay/PowerplayPanels.tsx · 454](../../src/components/powerplay/PowerplayPanels.tsx#L454) | JSX text |
| settings | [src/components/powerplay/PowerplaySettings.tsx · 56](../../src/components/powerplay/PowerplaySettings.tsx#L56) | feedback |
| commander | [src/components/studio/StoredModulesView.tsx · 81](../../src/components/studio/StoredModulesView.tsx#L81) | feedback |
| exploration | [src/components/system-search/SystemPanels.tsx · 744](../../src/components/system-search/SystemPanels.tsx#L744) | feedback |
| exobiology | [src/components/tactical-hud/ExobiologyIntelligence.tsx · 272](../../src/components/tactical-hud/ExobiologyIntelligence.tsx#L272) | feedback |
| overlay | [src/components/tactical-hud/IntelligenceConsole.tsx · 26](../../src/components/tactical-hud/IntelligenceConsole.tsx#L26) | configuration |
| mining | [src/components/tactical-hud/MiningIntelligence.tsx · 352](../../src/components/tactical-hud/MiningIntelligence.tsx#L352) | feedback |
| overlay | [src/components/tactical-hud/TacticalHudSettings.tsx · 1189](../../src/components/tactical-hud/TacticalHudSettings.tsx#L1189) | feedback |
| overlay | [src/components/tactical-hud/VrSettings.tsx · 136](../../src/components/tactical-hud/VrSettings.tsx#L136) | feedback |
| overlay | [src/components/tactical-hud/VrSettings.tsx · 138](../../src/components/tactical-hud/VrSettings.tsx#L138) | feedback |
| common | [src/lib/build-parts.ts · 125](../../src/lib/build-parts.ts#L125) | configuration |
| common | [src/lib/build-parts.ts · 132](../../src/lib/build-parts.ts#L132) | configuration |
| common | [src/lib/build-parts.ts · 137](../../src/lib/build-parts.ts#L137) | configuration |
| common | [src/lib/build-parts.ts · 145](../../src/lib/build-parts.ts#L145) | configuration |
| common | [src/lib/builder.ts · 232](../../src/lib/builder.ts#L232) | error review |
| common | [src/lib/builder.ts · 265](../../src/lib/builder.ts#L265) | error review |
| common | [src/lib/builder.ts · 266](../../src/lib/builder.ts#L266) | error review |
| common | [src/lib/builder.ts · 275](../../src/lib/builder.ts#L275) | error review |
| common | [src/lib/builder.ts · 367](../../src/lib/builder.ts#L367) | error review |
| common | [src/lib/builder.ts · 379](../../src/lib/builder.ts#L379) | error review |
| common | [src/lib/builder.ts · 382](../../src/lib/builder.ts#L382) | error review |
| common | [src/lib/builder.ts · 388](../../src/lib/builder.ts#L388) | error review |
| common | [src/lib/builder.ts · 394](../../src/lib/builder.ts#L394) | error review |
| common | [src/lib/builder.ts · 402](../../src/lib/builder.ts#L402) | error review |
| common | [src/lib/builder.ts · 407](../../src/lib/builder.ts#L407) | error review |
| common | [src/lib/builder.ts · 441](../../src/lib/builder.ts#L441) | error review |
| common | [src/lib/builder.ts · 468](../../src/lib/builder.ts#L468) | error review |
| common | [src/lib/elite-intel.ts · 29](../../src/lib/elite-intel.ts#L29) | configuration |
| common | [src/lib/elite-intel.ts · 30](../../src/lib/elite-intel.ts#L30) | configuration |
| common | [src/lib/elite-intel.ts · 31](../../src/lib/elite-intel.ts#L31) | configuration |
| common | [src/lib/elite-intel.ts · 32](../../src/lib/elite-intel.ts#L32) | configuration |
| common | [src/lib/elite-intel.ts · 35](../../src/lib/elite-intel.ts#L35) | configuration |
| common | [src/lib/elite-intel.ts · 38](../../src/lib/elite-intel.ts#L38) | configuration |
| common | [src/lib/elite-intel.ts · 39](../../src/lib/elite-intel.ts#L39) | configuration |
| common | [src/lib/elite-intel.ts · 40](../../src/lib/elite-intel.ts#L40) | configuration |
| common | [src/lib/elite-intel.ts · 41](../../src/lib/elite-intel.ts#L41) | configuration |
| common | [src/lib/elite-intel.ts · 46](../../src/lib/elite-intel.ts#L46) | configuration |
| common | [src/lib/elite-intel.ts · 49](../../src/lib/elite-intel.ts#L49) | configuration |
| common | [src/lib/elite-intel.ts · 50](../../src/lib/elite-intel.ts#L50) | configuration |
| common | [src/lib/elite-intel.ts · 51](../../src/lib/elite-intel.ts#L51) | configuration |
| common | [src/lib/elite-intel.ts · 52](../../src/lib/elite-intel.ts#L52) | configuration |
| common | [src/lib/elite-intel.ts · 57](../../src/lib/elite-intel.ts#L57) | configuration |
| common | [src/lib/elite-intel.ts · 60](../../src/lib/elite-intel.ts#L60) | configuration |
| common | [src/lib/elite-intel.ts · 61](../../src/lib/elite-intel.ts#L61) | configuration |
| common | [src/lib/elite-intel.ts · 62](../../src/lib/elite-intel.ts#L62) | configuration |
| common | [src/lib/elite-intel.ts · 63](../../src/lib/elite-intel.ts#L63) | configuration |
| common | [src/lib/elite-intel.ts · 68](../../src/lib/elite-intel.ts#L68) | configuration |
| common | [src/lib/elite-intel.ts · 71](../../src/lib/elite-intel.ts#L71) | configuration |
| common | [src/lib/elite-intel.ts · 72](../../src/lib/elite-intel.ts#L72) | configuration |
| common | [src/lib/elite-intel.ts · 73](../../src/lib/elite-intel.ts#L73) | configuration |
| common | [src/lib/elite-intel.ts · 74](../../src/lib/elite-intel.ts#L74) | configuration |
| common | [src/lib/elite-intel.ts · 77](../../src/lib/elite-intel.ts#L77) | configuration |
| common | [src/lib/elite-intel.ts · 78](../../src/lib/elite-intel.ts#L78) | configuration |
| common | [src/lib/elite-intel.ts · 79](../../src/lib/elite-intel.ts#L79) | configuration |
| common | [src/lib/elite-intel.ts · 82](../../src/lib/elite-intel.ts#L82) | configuration |
| common | [src/lib/elite-intel.ts · 85](../../src/lib/elite-intel.ts#L85) | configuration |
| common | [src/lib/elite-intel.ts · 86](../../src/lib/elite-intel.ts#L86) | configuration |
| common | [src/lib/elite-intel.ts · 87](../../src/lib/elite-intel.ts#L87) | configuration |
| common | [src/lib/elite-intel.ts · 88](../../src/lib/elite-intel.ts#L88) | configuration |
| common | [src/lib/elite-intel.ts · 91](../../src/lib/elite-intel.ts#L91) | configuration |
| common | [src/lib/elite-intel.ts · 94](../../src/lib/elite-intel.ts#L94) | configuration |
| common | [src/lib/elite-intel.ts · 97](../../src/lib/elite-intel.ts#L97) | configuration |
| common | [src/lib/elite-intel.ts · 98](../../src/lib/elite-intel.ts#L98) | configuration |
| common | [src/lib/elite-intel.ts · 99](../../src/lib/elite-intel.ts#L99) | configuration |
| common | [src/lib/elite-intel.ts · 102](../../src/lib/elite-intel.ts#L102) | configuration |
| common | [src/lib/elite-intel.ts · 103](../../src/lib/elite-intel.ts#L103) | configuration |
| common | [src/lib/elite-intel.ts · 104](../../src/lib/elite-intel.ts#L104) | configuration |
| common | [src/lib/elite-intel.ts · 107](../../src/lib/elite-intel.ts#L107) | configuration |
| common | [src/lib/elite-intel.ts · 109](../../src/lib/elite-intel.ts#L109) | configuration |
| common | [src/lib/elite-intel.ts · 826](../../src/lib/elite-intel.ts#L826) | configuration |
| common | [src/lib/elite-intel.ts · 832](../../src/lib/elite-intel.ts#L832) | configuration |
| engineering | [src/lib/engineer-planner.ts · 384](../../src/lib/engineer-planner.ts#L384) | error review |
| engineering | [src/lib/engineer-planner.ts · 529](../../src/lib/engineer-planner.ts#L529) | configuration |
| engineering | [src/lib/engineer-planner.ts · 547](../../src/lib/engineer-planner.ts#L547) | configuration |
| engineering | [src/lib/engineer-planner.ts · 558](../../src/lib/engineer-planner.ts#L558) | configuration |
| engineering | [src/lib/engineer-planner.ts · 644](../../src/lib/engineer-planner.ts#L644) | error review |
| engineering | [src/lib/engineer-planner.ts · 656](../../src/lib/engineer-planner.ts#L656) | error review |
| engineering | [src/lib/engineer-planner.ts · 673](../../src/lib/engineer-planner.ts#L673) | error review |
| engineering | [src/lib/engineer-planner.ts · 679](../../src/lib/engineer-planner.ts#L679) | error review |
| engineering | [src/lib/engineer-planner.ts · 695](../../src/lib/engineer-planner.ts#L695) | error review |
| engineering | [src/lib/engineer-planner.ts · 700](../../src/lib/engineer-planner.ts#L700) | error review |
| engineering | [src/lib/engineer-planner.ts · 713](../../src/lib/engineer-planner.ts#L713) | error review |
| exploration | [src/lib/explorer.ts · 332](../../src/lib/explorer.ts#L332) | error review |
| exploration | [src/lib/explorer.ts · 352](../../src/lib/explorer.ts#L352) | error review |
| exploration | [src/lib/explorer.ts · 363](../../src/lib/explorer.ts#L363) | error review |
| exploration | [src/lib/explorer.ts · 365](../../src/lib/explorer.ts#L365) | error review |
| exploration | [src/lib/explorer.ts · 367](../../src/lib/explorer.ts#L367) | error review |
| exploration | [src/lib/explorer.ts · 376](../../src/lib/explorer.ts#L376) | error review |
| exploration | [src/lib/explorer.ts · 391](../../src/lib/explorer.ts#L391) | error review |
| exploration | [src/lib/explorer.ts · 394](../../src/lib/explorer.ts#L394) | error review |
| exploration | [src/lib/explorer.ts · 410](../../src/lib/explorer.ts#L410) | error review |
| common | [src/lib/intelligence.ts · 68](../../src/lib/intelligence.ts#L68) | error review |
| common | [src/lib/intelligence.ts · 87](../../src/lib/intelligence.ts#L87) | error review |
| engineering | [src/lib/material-sources.ts · 104](../../src/lib/material-sources.ts#L104) | error review |
| engineering | [src/lib/material-sources.ts · 123](../../src/lib/material-sources.ts#L123) | error review |
| notifications | [src/lib/mining-notifications.ts · 70](../../src/lib/mining-notifications.ts#L70) | configuration |
| navigation | [src/lib/navigation-plan.ts · 222](../../src/lib/navigation-plan.ts#L222) | configuration |
| common | [src/lib/operations.ts · 412](../../src/lib/operations.ts#L412) | configuration |
| common | [src/lib/operations.ts · 432](../../src/lib/operations.ts#L432) | configuration |
| powerplay | [src/lib/powerplay-intelligence.ts · 155](../../src/lib/powerplay-intelligence.ts#L155) | configuration |
| powerplay | [src/lib/powerplay-intelligence.ts · 176](../../src/lib/powerplay-intelligence.ts#L176) | configuration |
| powerplay | [src/lib/powerplay.ts · 134](../../src/lib/powerplay.ts#L134) | configuration |
| powerplay | [src/lib/powerplay.ts · 143](../../src/lib/powerplay.ts#L143) | configuration |
| common | [src/lib/preview-backend.ts · 55](../../src/lib/preview-backend.ts#L55) | error review |
| common | [src/lib/preview-backend.ts · 65](../../src/lib/preview-backend.ts#L65) | error review |
| common | [src/lib/preview-backend.ts · 101](../../src/lib/preview-backend.ts#L101) | error review |
| common | [src/lib/preview-backend.ts · 109](../../src/lib/preview-backend.ts#L109) | error review |
| common | [src/lib/preview-backend.ts · 113](../../src/lib/preview-backend.ts#L113) | error review |
| common | [src/lib/preview-backend.ts · 167](../../src/lib/preview-backend.ts#L167) | error review |
| common | [src/lib/route-knowledge.ts · 48](../../src/lib/route-knowledge.ts#L48) | configuration |
| common | [src/lib/route-knowledge.ts · 55](../../src/lib/route-knowledge.ts#L55) | configuration |
| common | [src/lib/route-knowledge.ts · 64](../../src/lib/route-knowledge.ts#L64) | configuration |
| common | [src/lib/route-knowledge.ts · 66](../../src/lib/route-knowledge.ts#L66) | configuration |
| common | [src/lib/route-knowledge.ts · 70](../../src/lib/route-knowledge.ts#L70) | configuration |
| common | [src/lib/route-knowledge.ts · 72](../../src/lib/route-knowledge.ts#L72) | configuration |
| speech | [src/lib/route-voice.ts · 60](../../src/lib/route-voice.ts#L60) | configuration |
| common | [src/lib/routes.ts · 17](../../src/lib/routes.ts#L17) | error review |
| speech | [src/lib/ship-build-voice.ts · 44](../../src/lib/ship-build-voice.ts#L44) | configuration |
| commander | [src/lib/ship-models.ts · 15](../../src/lib/ship-models.ts#L15) | error review |
| commander | [src/lib/ship-models.ts · 36](../../src/lib/ship-models.ts#L36) | error review |
| commander | [src/lib/ship-models.ts · 37](../../src/lib/ship-models.ts#L37) | error review |
| commander | [src/lib/ship-models.ts · 50](../../src/lib/ship-models.ts#L50) | error review |
| commander | [src/lib/ship-models.ts · 52](../../src/lib/ship-models.ts#L52) | error review |
| commander | [src/lib/ship-models.ts · 63](../../src/lib/ship-models.ts#L63) | error review |
| commander | [src/lib/ship-models.ts · 65](../../src/lib/ship-models.ts#L65) | error review |
| commander | [src/lib/ship-models.ts · 70](../../src/lib/ship-models.ts#L70) | error review |
| commander | [src/lib/ship-models.ts · 73](../../src/lib/ship-models.ts#L73) | error review |
| commander | [src/lib/ship-models.ts · 79](../../src/lib/ship-models.ts#L79) | error review |
| common | [src/lib/slef.ts · 47](../../src/lib/slef.ts#L47) | error review |
| common | [src/lib/slef.ts · 51](../../src/lib/slef.ts#L51) | error review |
| common | [src/lib/slef.ts · 101](../../src/lib/slef.ts#L101) | error review |
| common | [src/lib/slef.ts · 116](../../src/lib/slef.ts#L116) | error review |
| common | [src/lib/slef.ts · 118](../../src/lib/slef.ts#L118) | error review |
| common | [src/lib/slef.ts · 136](../../src/lib/slef.ts#L136) | error review |
| common | [src/lib/slef.ts · 139](../../src/lib/slef.ts#L139) | error review |
| common | [src/lib/slef.ts · 196](../../src/lib/slef.ts#L196) | error review |
| common | [src/lib/station-services.ts · 13](../../src/lib/station-services.ts#L13) | configuration |
| common | [src/lib/station-services.ts · 14](../../src/lib/station-services.ts#L14) | configuration |
| common | [src/lib/station-services.ts · 15](../../src/lib/station-services.ts#L15) | configuration |
| common | [src/lib/station-services.ts · 16](../../src/lib/station-services.ts#L16) | configuration |
| common | [src/lib/station-services.ts · 17](../../src/lib/station-services.ts#L17) | configuration |
| common | [src/lib/station-services.ts · 18](../../src/lib/station-services.ts#L18) | configuration |
| common | [src/lib/station-services.ts · 19](../../src/lib/station-services.ts#L19) | configuration |
| common | [src/lib/station-services.ts · 20](../../src/lib/station-services.ts#L20) | configuration |
| common | [src/lib/station-services.ts · 21](../../src/lib/station-services.ts#L21) | configuration |
| common | [src/lib/station-services.ts · 22](../../src/lib/station-services.ts#L22) | configuration |
| common | [src/lib/station-services.ts · 23](../../src/lib/station-services.ts#L23) | configuration |
| common | [src/lib/station-services.ts · 24](../../src/lib/station-services.ts#L24) | configuration |
| common | [src/lib/station-services.ts · 25](../../src/lib/station-services.ts#L25) | configuration |
| common | [src/lib/station-services.ts · 26](../../src/lib/station-services.ts#L26) | configuration |
| common | [src/lib/station-services.ts · 29](../../src/lib/station-services.ts#L29) | configuration |
| common | [src/lib/station-services.ts · 33](../../src/lib/station-services.ts#L33) | configuration |
| common | [src/lib/surface-client.ts · 148](../../src/lib/surface-client.ts#L148) | error review |
| navigation | [src/lib/surface-navigation.ts · 92](../../src/lib/surface-navigation.ts#L92) | error review |
| navigation | [src/lib/surface-navigation.ts · 118](../../src/lib/surface-navigation.ts#L118) | configuration |
| navigation | [src/lib/surface-navigation.ts · 123](../../src/lib/surface-navigation.ts#L123) | configuration |
| navigation | [src/lib/surface-navigation.ts · 127](../../src/lib/surface-navigation.ts#L127) | configuration |
| navigation | [src/lib/surface-navigation.ts · 130](../../src/lib/surface-navigation.ts#L130) | configuration |
| navigation | [src/lib/surface-navigation.ts · 148](../../src/lib/surface-navigation.ts#L148) | configuration |
| navigation | [src/lib/surface-navigation.ts · 154](../../src/lib/surface-navigation.ts#L154) | configuration |
| navigation | [src/lib/surface-navigation.ts · 169](../../src/lib/surface-navigation.ts#L169) | configuration |
| common | [src/lib/system-intelligence.ts · 83](../../src/lib/system-intelligence.ts#L83) | configuration |
| common | [src/lib/system-intelligence.ts · 84](../../src/lib/system-intelligence.ts#L84) | configuration |
| common | [src/lib/system-intelligence.ts · 85](../../src/lib/system-intelligence.ts#L85) | configuration |
| common | [src/lib/system-intelligence.ts · 86](../../src/lib/system-intelligence.ts#L86) | configuration |
| common | [src/lib/system-intelligence.ts · 87](../../src/lib/system-intelligence.ts#L87) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 24](../../src/lib/tactical-hud/intelligence-actions.ts#L24) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 25](../../src/lib/tactical-hud/intelligence-actions.ts#L25) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 26](../../src/lib/tactical-hud/intelligence-actions.ts#L26) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 27](../../src/lib/tactical-hud/intelligence-actions.ts#L27) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 28](../../src/lib/tactical-hud/intelligence-actions.ts#L28) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 30](../../src/lib/tactical-hud/intelligence-actions.ts#L30) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 35](../../src/lib/tactical-hud/intelligence-actions.ts#L35) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 39](../../src/lib/tactical-hud/intelligence-actions.ts#L39) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 41](../../src/lib/tactical-hud/intelligence-actions.ts#L41) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 45](../../src/lib/tactical-hud/intelligence-actions.ts#L45) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 47](../../src/lib/tactical-hud/intelligence-actions.ts#L47) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 52](../../src/lib/tactical-hud/intelligence-actions.ts#L52) | configuration |
| overlay | [src/lib/tactical-hud/intelligence-actions.ts · 57](../../src/lib/tactical-hud/intelligence-actions.ts#L57) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 162](../../src/lib/tactical-hud/live-scene.ts#L162) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 164](../../src/lib/tactical-hud/live-scene.ts#L164) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 167](../../src/lib/tactical-hud/live-scene.ts#L167) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 223](../../src/lib/tactical-hud/live-scene.ts#L223) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 229](../../src/lib/tactical-hud/live-scene.ts#L229) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 234](../../src/lib/tactical-hud/live-scene.ts#L234) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 244](../../src/lib/tactical-hud/live-scene.ts#L244) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 248](../../src/lib/tactical-hud/live-scene.ts#L248) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 356](../../src/lib/tactical-hud/live-scene.ts#L356) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 359](../../src/lib/tactical-hud/live-scene.ts#L359) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 364](../../src/lib/tactical-hud/live-scene.ts#L364) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 378](../../src/lib/tactical-hud/live-scene.ts#L378) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 395](../../src/lib/tactical-hud/live-scene.ts#L395) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 414](../../src/lib/tactical-hud/live-scene.ts#L414) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 418](../../src/lib/tactical-hud/live-scene.ts#L418) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 424](../../src/lib/tactical-hud/live-scene.ts#L424) | configuration |
| overlay | [src/lib/tactical-hud/live-scene.ts · 425](../../src/lib/tactical-hud/live-scene.ts#L425) | configuration |
| overlay | [src/lib/tactical-hud/paint.ts · 338](../../src/lib/tactical-hud/paint.ts#L338) | configuration |
| overlay | [src/lib/tactical-hud/paint.ts · 339](../../src/lib/tactical-hud/paint.ts#L339) | configuration |
| overlay | [src/lib/tactical-hud/paint.ts · 340](../../src/lib/tactical-hud/paint.ts#L340) | configuration |
| overlay | [src/lib/tactical-hud/paint.ts · 640](../../src/lib/tactical-hud/paint.ts#L640) | error review |
| overlay | [src/lib/tactical-hud/perspective.ts · 7](../../src/lib/tactical-hud/perspective.ts#L7) | error review |
| overlay | [src/lib/tactical-hud/skin.ts · 55](../../src/lib/tactical-hud/skin.ts#L55) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 62](../../src/lib/tactical-hud/skin.ts#L62) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 69](../../src/lib/tactical-hud/skin.ts#L69) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 76](../../src/lib/tactical-hud/skin.ts#L76) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 83](../../src/lib/tactical-hud/skin.ts#L83) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 90](../../src/lib/tactical-hud/skin.ts#L90) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 115](../../src/lib/tactical-hud/skin.ts#L115) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 142](../../src/lib/tactical-hud/skin.ts#L142) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 144](../../src/lib/tactical-hud/skin.ts#L144) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 149](../../src/lib/tactical-hud/skin.ts#L149) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 256](../../src/lib/tactical-hud/skin.ts#L256) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 260](../../src/lib/tactical-hud/skin.ts#L260) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 285](../../src/lib/tactical-hud/skin.ts#L285) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 286](../../src/lib/tactical-hud/skin.ts#L286) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 290](../../src/lib/tactical-hud/skin.ts#L290) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 319](../../src/lib/tactical-hud/skin.ts#L319) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 320](../../src/lib/tactical-hud/skin.ts#L320) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 321](../../src/lib/tactical-hud/skin.ts#L321) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 324](../../src/lib/tactical-hud/skin.ts#L324) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 358](../../src/lib/tactical-hud/skin.ts#L358) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 359](../../src/lib/tactical-hud/skin.ts#L359) | configuration |
| overlay | [src/lib/tactical-hud/skin.ts · 360](../../src/lib/tactical-hud/skin.ts#L360) | configuration |
| overlay | [src/lib/tactical-hud/store.ts · 227](../../src/lib/tactical-hud/store.ts#L227) | configuration |
| exobiology | [src/lib/use-exobiology-community.ts · 58](../../src/lib/use-exobiology-community.ts#L58) | configuration |
| exobiology | [src/lib/use-exobiology-community.ts · 59](../../src/lib/use-exobiology-community.ts#L59) | configuration |
| common | [src/lib/use-route-knowledge.ts · 17](../../src/lib/use-route-knowledge.ts#L17) | error review |
| common | [src/lib/use-route-knowledge.ts · 19](../../src/lib/use-route-knowledge.ts#L19) | error review |
| common | [src/lib/use-route-knowledge.ts · 24](../../src/lib/use-route-knowledge.ts#L24) | error review |
| speech | [src/lib/voice-commander.ts · 12](../../src/lib/voice-commander.ts#L12) | configuration |
| speech | [src/lib/voice-commander.ts · 14](../../src/lib/voice-commander.ts#L14) | configuration |
| speech | [src/lib/voice-commander.ts · 21](../../src/lib/voice-commander.ts#L21) | configuration |
| common | [src/main.tsx · 78](../../src/main.tsx#L78) | error review |

## L7 evidence

L7 localizes the English dashboard fallbacks found in the commander summary and system counts. Russian onboarding copy still needs a native-speaking review. [Defect register](LOCALIZATION_DEFECT_REGISTER.md)
