# Overlay and widget inventory

| Surface | Presentation and update owner | L5 coverage and remaining issues |
| --- | --- | --- |
| Surface Tracker compass, journey status, target and survey readouts | `surface.rs`, `SurfaceTracker.tsx`, `surface-navigation.ts`. Status telemetry plus the existing one-second freshness tick | Native caption, semantic status, cardinal turn wording, material name and coordinates. Existing compass letters remain stable. Inspect fit in compact mode across display scales. |
| Exobiology Tracker, sample chain and guidance | `surface.rs`, `ExobiologyTracker.tsx`, exobiology workspace. Journal progress and position | Caption and previously migrated labels follow the locale revision. `SamplingCompass` guidance messages from the existing model still require semantic descriptors. |
| Navigation HUD, route, countdown and shortcuts | `navigation_overlay.rs`, `NavigationOverlay.tsx`, `navigation-plan.ts`. The current route, Status projections and countdown | Translated route kind, state, complete and empty labels. Existing schedule labels and native warning text still carry source English. |
| Fleet Carrier Companion | `carrier_overlay.rs`, `FleetCarrier.tsx`. Current carrier projection and projected clock | Localized caption and existing web labels. Provider-supplied names and legacy operation status retain their existing render path. |
| Game notifications | `explorer_overlay.rs` and `Notifications.tsx`. One existing presentation stream with ready/ack and expiry | Shared card, typed visual text where supplied, historical fallback and native caption. Game foreground acceptance needs a native session. |
| Tactical HUD telemetry and activity header | `live-scene.ts`, `store.ts`, `paint.ts`, `hud_telemetry.rs`. Production revisions with existing status poll and expiry clock | Live panel labels, numeric precision, existing mode and layer geometry. Raw context and selected freeform journal fields retain source wording. |
| Tactical HUD prospector advisory, asteroid scan and mining session | Same path, fed by the Rust mining projection | Labels, advice tier, known minerals and mining lifecycle. Unknown materials and recorded composition facts use their original values. |
| Tactical HUD exobiology sample tracking, surface survey and expedition footer | Same path, fed by the Rust biological projection | Sample lifecycle, separation, known species and variants, environmental and other readout labels. Atmospheric descriptions retain source wording. |
| Tactical HUD target, defensive, mission and combat reward cards | Same path, fed by the active combat projection | Panel labels, live notices covered by message keys, measurements and expiry. Target rank, legal status, free-text advisories and mission names remain captured or English. |
| HUD editor, browser preview, synthetic scenes, VR calibration and replay | `TacticalHudSettings.tsx`, `AdaptiveHudSettings.tsx`, `HudPreview.tsx`, `skin.ts`, `paint.ts` | Existing migrated controls and selected new labels. Some demonstration-only labels and scenario descriptions are English. Game/VR artwork and display scaling still need physical acceptance. |

Desktop overlays use the WebView system fonts. Tactical HUD textures use the
bundled Roboto Condensed family. Rendering and subscriptions follow each
surface's existing update path. This phase added no widgets to the registry.
[Localization coverage](LOCALIZATION_TRANSLATION_COVERAGE.md)
