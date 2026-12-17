# Copperhead artwork integration

Implemented and validated locally on 14 December 2026 in an isolated checkout of FrameShift Command `2.0.0`. The assets and screenshots are ready for manual review.

## Verified identity

| Field | Verified value |
| --- | --- |
| Ship and manufacturer | Copperhead, Faulcon DeLacy |
| Launch | 9 December 2026, ARX early access with Law & Disorder |
| Landing pad | Medium |
| Journal identifier | `MediumSmuggler01` |
| Numeric hull ID | `129051870` |
| FDevIDs entitlement | `ELITE_V_MEDIUM_SMUGGLER_01` |
| FrameShift fitting key | `mediumsmuggler01` |

FDevIDs supplies the journal identifier, numeric ID and entitlement. EDSY database `425009902`, ship 19, independently confirms the journal identifier. The [Copperhead fitting catalogue](copperhead-support.md) already in `2.0.0` supplies the in-game loadout and slot mappings. [Pinned FDevIDs ship table](https://github.com/EDCD/FDevIDs/blob/87e3d7922bf335ac20006fa4c30717937a359033/shipyard.csv) · [EDSY database](https://edsy.org/eddb.js) · [Frontier update notes](https://store.steampowered.com/news/app/359320/view/676265139769446348)

## Assets and provenance

| Asset | Canvas and encoding | Size | Method |
| --- | --- | ---: | --- |
| [Hangar banner](../public/ships/artwork/mediumsmuggler01.webp) | 2172 × 724 opaque WebP, quality 88 | 230,314 bytes | Official hull reference in the established amber hangar style. Anaconda Mk II supplied the lighting and framing reference. |
| [Ship photo](../public/ships/photos/mediumsmuggler01.webp) | 1920 × 1080 opaque WebP, quality 88 | 230,826 bytes | Full-frame re-encode of Frontier's standard Copperhead capture. |
| [Combat cutout](../public/ships/combat/mediumsmuggler01-cutout.webp) | 1000 × 600 alpha WebP, quality 93 | 136,774 bytes | Isolated hull from the official capture, preserving the front three-quarter perspective. |
| [Combat schematic](../public/ships/combat/mediumsmuggler01-schematic.webp) | 1000 × 1000 alpha WebP, quality 93 | 145,234 bytes | Cyan seam lines and navy surfaces based on the Copperhead cutout. Anaconda Mk II supplied the palette and line style. |

Frontier's standard screenshot supplied the hull geometry. The hangar capture and official trailer corroborated the model. The banner follows the existing image-generation and WebP workflow. The Combat variants use the transparent WebP dimensions and quality of the existing Combat workflow. The manifests record the source and output hashes and generation prompts. [Official ship profile](https://www.elitedangerous.com/store/ships/copperhead) · [Standard capture](https://cms-cdn.zaonce.net/2026-11/ed-copperhead-screenshots-standard-1920x1080.jpg) · [Hangar capture](https://cms-cdn.zaonce.net/2026-11/ed-copperhead-hanger-image-1920x1080.jpg) · [Launch trailer](https://www.youtube.com/watch?v=2RIZVKC8kxo)

FrameShift Command uses Elite Dangerous imagery owned by Frontier Developments plc under its non-commercial community media terms. FrameShift Command is an independent fan project. Frontier's forum page was unavailable during validation. A community reproduction and EDSY's published attribution corroborate the non-commercial terms. [Frontier's media usage rules](https://forums.frontier.co.uk/threads/elite-dangerous-media-usage-rules.510879/) · [Community reproduction](https://rci.mybb.ru/viewtopic.php?id=629&p=2) · [EDSY attribution](https://github.com/taleden/EDSY/blob/master/index-beta.html)

## Visual review

The six-ship comparison includes Krait Mk II, Python Mk II, Cobra Mk V, Anaconda and Anaconda Mk II. The Copperhead matches the collection's dark text area, amber practical lighting, metallic surfaces and right-side composition. The complete cockpit, circular dorsal detail and separated grille pods stay visible. The reference angle points the Copperhead toward the right, and the paint and fine surface styling remain illustrative. The revised schematic has a clean alpha edge and fine linework across the visible hull. Combat screenshots show the entire cutout and schematic in their frames.

The local review copy in `.tools/copperhead-evidence` includes the six-ship contact sheet, dashboard, Fleet, ship details and planner screenshots, Combat panel screenshots, and image dimensions, alpha bounds and checksums.

## Integration and verification

The existing resolvers handle the journal ID and planner key. Existing saved ship records gain art when displayed through these resolvers, without a journal replay or migration. Fleet, ship details and the legacy current-ship record share the photo viewer, which now opens the matching photo directly when a hull has neither a bundled vector nor a user-imported model. The dashboard, Build Planner, and both current and recent Combat targets use their existing local asset paths. The notifications and live native Tactical HUD have no per-hull raster slot. Their existing text and icon layouts remain in place.

| Check | Result |
| --- | --- |
| Full frontend unit suite | 4,736 tests passed across 151 files, including the existing Copperhead fitting suite, Combat art, photos, and other hulls. |
| Playwright on Windows Edge | Three specs passed. Copperhead validation covered the dashboard, Fleet, ship details, Build Planner, Combat status, loadout, and scanned targets with external HTTP blocked. Combat fit and transparency passed at 1904, 1064, and 744 px. |
| TypeScript and ESLint | `npm run check` and `npm run lint` passed. |
| Production-mode Preview frontend | `npm run build:preview` passed. The build contained all 251 registered ship paths with exact filename case and four matching Copperhead hashes. |
| Combat artwork regeneration | A scratch run rebuilt the 49 vector-derived entries and retained the Copperhead entry. |
| Existing artwork | Git diff verified that all existing ship images were byte-for-byte unchanged. The only modified file under the existing art tree was the Combat notice. |
| Startup and journal processing | The new 743,148 image bytes stay in local static assets. Existing components request the image for the selected or displayed hull. The change adds no extraction, network requests or image decoding to journal ingestion. Startup and ingestion timing were not benchmarked. |

Windows browser validation and strict case checks cover the shared frontend package. Native Linux, live gameplay, and native VR were outside this local verification. The local checkout has no separate Copperhead SVG or 3D model because the checked upstream hull collection did not have one. The shipped photo and transparent illustrations cover the existing artwork slots. A user-imported 3D model remains supported by the shared viewer.

## Modified files

- Artwork under `public/ships`: `artwork/mediumsmuggler01.webp`, `photos/mediumsmuggler01.webp`, `combat/mediumsmuggler01-cutout.webp`, `combat/mediumsmuggler01-schematic.webp`, `combat/NOTICES.md`.
- Data under `data`: `ship-artwork-index.json`, `ship-artwork.json`, `ship-media.json`, `combat-ship-art.json`, `combat-ship-art-generation.json`.
- Packaging and UI: `scripts/build-combat-ship-art.mjs`, `src/components/ShipVisual.tsx`.
- Tests: `src/components/CombatShipArt.test.tsx`, `src/components/ShipVisual.test.tsx`, `src/lib/ship-artwork.test.ts`, `tests/ui/copperhead-artwork.spec.ts`.
- Documentation: `docs/COMBAT-VISUALS.md`, `docs/COPPERHEAD-ARTWORK-INTEGRATION-REPORT.md`, `docs/copperhead-support.md`.
