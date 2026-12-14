# Combat ship visuals

Combined Preview **0.12.1-preview.1**, developed on `preview`; stable Master/public v0.12.0 are unchanged. All combined features are retained. Close Preview and install `.tools/preview/delivery/FrameShift Command Preview_0.12.1-preview.1_x64-setup.exe` to compare the real application.

The My Ship and Weapon & Utility Loadout panels follow the [approved reference](design/combat-reference.png): a wide transparent silver-blue ship above its name/readings, vertical SYS/ENG/WEP bars with distinct orange/cyan/red channels, heat on the right, and a blue technical hull illustration beside configured weapons/utilities. Recent scan thumbnails use exact-hull cut-outs as well. Existing current-target cinematic artwork and other pages keep their existing image selections.

The current ship was verified as Federal Corvette. It has two new transparent AI assets: [ship render](../public/ships/combat/federation_corvette-cutout-ai.png) and [schematic](../public/ships/combat/federation_corvette-schematic-ai.png). Built-in image generation used the user's mock-up as style reference and the bundled Frontier Corvette image as hull reference. [Exact prompts and inputs](../data/combat-ship-art-generation.json).

All **49** bundled hull SVGs have local vector-derived cut-out and schematic variants. These preserve their actual geometry rather than placing the Corvette on another hull. Their style is an illustration; they are not all new AI renders. The [asset index](../data/combat-ship-art.json) records exact source hashes. Rebuild them with `node scripts/build-combat-ship-art.mjs`; premium AI files are preserved and preferred when present. The runtime loads only the relevant local assets, with no provider calls. Failure falls back to the same hull's illustration and then a neutral unavailable state. Alias, hull and view changes reset the fallback correctly.

The reference's AI ship silhouette is not an accurate Federal Corvette. The implementation preserves the actual long Corvette shape instead of reproducing a different ship under that name. Consequently this is a close match to the panel styling and composition, **not a pixel-identical copy** of the illustration. Paint, kit and schematic accents are illustrative; no fitted-hardpoint locations, damage, heat percentage or ammunition information is inferred from the artwork. Status, configured module rows, source timing, Commander switching and replay evidence remain driven by the existing data.

The [Copperhead](COPPERHEAD-ARTWORK-INTEGRATION-REPORT.md) has two transparent illustrations based on the official Frontier screenshot. The Combat build keeps these raster-reference derivatives when it rebuilds the vector-derived fleet.

## Checks

TypeScript validation and **733 frontend tests** passed. **12 browser cases** passed, covering existing operational layouts at eight window sizes, unchanged target/telemetry behavior, transparent artwork, hull/view switching, same-hull error fallbacks, neutral unknown hulls, and no horizontal overflow in the new panels at 1904, 1064, 744 and 544 px. [Packaged Preview acceptance](combat-visuals-native.json) uses isolated synthetic journals only. Actual gameplay and physical monitor/DPI acceptance remain manual. Installer execution is not part of the checks.

![Actual My Ship panel at the half-screen viewport](screenshots/combat-art/combat-status-1064.png)

![Actual loadout panel at the half-screen viewport](screenshots/combat-art/combat-loadout-1064.png)

Upstream hull licenses and Frontier ownership remain in [asset notices](../public/ships/combat/NOTICES.md) and the existing notices. No journal or production database writes are introduced.
