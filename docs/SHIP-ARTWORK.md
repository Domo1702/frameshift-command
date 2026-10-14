# Cinematic ship backgrounds

Pre-Phase-2 work on `feature/dashboard-redesign-preview`. The Commander banner now prefers a dedicated AI artwork for every one of the 48 ships in the project's bundled reference catalog. Ship identifiers and aliases come from the existing reference catalog. Unknown/future hulls keep explicit fallbacks rather than showing another ship.

## Storage and selection

- `public/ships/artwork/`: one opaque WebP per hull. These files are copied into the frontend build and bundled with the desktop app; no website access, AI account, API key or runtime generation is required.
- The 48 encoded images total 13,495,646 bytes (13.5 MB decimal / 12.9 MiB), excluding existing photos and other application resources.
- `data/ship-artwork-index.json`: small runtime lookup containing name, journal identifiers, path and dimensions. The banner loads only the selected image.
- `data/ship-artwork.json`: development provenance containing source URLs, reference/generated hashes, dimensions, file sizes, exact prompts and review notes. This larger record is not imported into the app runtime.
- Original generated PNGs remain in Codex's local generated-image directory. The previously approved Corvette sample also remains in `docs/artwork-previews/`. PNG originals are not all duplicated into the installer or repository; retain them separately when archiving the art project.
- Reference comparisons are in `docs/artwork-previews/comparisons/`; actual app screenshots are in `docs/screenshots/cinematic-*.png`.

Selection order is cinematic WebP, existing reference photo, matching hull SVG, then an explicit unavailable state. Artwork failures reset on profile or active-hull changes. Commander name, balance, custom ship name, location and fitted statistics stay real UI content, independently updated from journal data. The artwork credit identifies AI artwork and Frontier's ship design. The image is fitted inside the banner to preserve its full composition.

## Creation and review

Built-in `image_gen` produced a separate image for each ship. Each bundled Frontier/Inara photo was inspected and supplied as the identity reference, with the approved Corvette sample used only for lighting/environment guidance. Prompts preserve hull shape, cockpit, engines, proportions and paint while adding a cinematic amber-lit hangar, reflections and dark text-safe space. The cropped Cobra Mk IV photo was supplemented with its bundled full-hull SVG illustration. Mandalay, Type-7 and Type-8 received targeted framing refinements.

These are reference-guided illustrations, not pixel-identical game renders or the player's exact paint/loadout. Visual comparison checks the recognizable silhouette and major features; fine generated details can vary. Original source ownership and notices remain applicable. No new external reference images were downloaded, and ship designs are not reclassified as MIT-licensed.

`scripts/package-ship-artwork.py` encodes selected PNGs as WebP at their original dimensions and creates read-only comparison thumbnails. It does not generate or redesign images. It uses local Pillow and an ignored `.tools/ship-artwork-progress.json` work log. Generation itself stays on the built-in image tool; the exact final prompt for each shipped image is in the provenance record.

## Validation boundaries

Asset checks cover complete catalog/alias coverage, unique hull files, WebP signatures, reference matching and encoded hashes. Browser coverage decodes all 48 files while external requests are blocked, switches active hulls, retains credit readings, and checks portrait/wide layouts and failure fallbacks. Packaging/live-gameplay verification of the redesigned app remains Phase 2 work. This change does not publish an installer or update production 0.2.7.
