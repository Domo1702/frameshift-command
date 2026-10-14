# Material inventory illustrations

The Materials preview uses 66 original AI-generated illustrations covering all 137
catalog materials (28 Raw, 64 Manufactured, 45 Encoded). The user-supplied Surface
Materials HUD mock-up guides the faceted crystals, bright highlights, dark metal,
orange/cyan accents and transparent item presentation. These are illustrations in
that style, not extracted pixels from the mock-up or official game icons.

The 50 standard manufactured materials each have a distinct item illustration,
guided by the user's separate Manufactured tab reference: chemical containers and
red isolator canisters, copper wiring, individual heat exchangers, shielding boxes,
composite blocks, focus crystal fragments, capacitors, conductors and mechanical
parts. This replaces the former repeated family images. Raw specimens retain six
mineral palettes, including gold for Polonium. Encoded families retain their data
hardware. The 14 special manufactured Guardian/Thargoid materials retain their
two appropriate alien-component family images. Names, quantities, capacities and grades continue to
come from the existing catalog/journal logic. Colours and shapes are illustrative
and do not claim the physical appearance of the real chemical elements.

## Bundled assets and provenance

- `public/materials/artwork/*.webp`: 256 × 256 RGBA illustrations, available offline.
- `data/material-artwork-index.json`: stable material symbols and local paths; only
  this compact index is imported at runtime.
- `data/material-artwork.json`: built-in image_gen mode, full final prompt set,
  assignments, dimensions, byte sizes, original-output and packaged-file hashes.
- `docs/artwork-previews/materials/manufactured-reference.png`: the user's
  Manufactured mock-up, preserved for visual comparison. Its SHA-256 is recorded
  in the manifest. It guides artwork only; labels, category assignments, quantities
  and locations shown in that mock-up do not replace actual catalog/journal data.
- `scripts/package-material-artwork.py`: validates complete catalog coverage and
  alpha, downsizes/re-encodes the selected PNG outputs without redesigning them,
  and creates the QA contact sheet. Original PNGs remain in the built-in tool's
  generated-images directory. Local source paths are kept only in the ignored
  `.tools/material-artwork-progress.json` packaging input.

The shared `MaterialArtwork` component is used by inventory tiles, the material
details dialog, the dashboard Materials Watchlist and the independent Surface
Tracker. Images are decorative beside real material labels; list images load
lazily, while detail/tracker images load eagerly. Their layout dimensions are
reserved. A failed or unsupported image falls back to the category symbol without
removing the material's information or actions.

## Verification

Artwork tests require each catalog symbol exactly once, validate every packaged
file's hash and WebP header, enforce an asset budget under 2 MB, and exercise failed
image recovery. They also require 50 distinct paths for the standard manufactured
catalog entries. Browser tests load every illustration and verify tile bounds,
details and tracker artwork at the primary native client size 1064 × 921, wider
1584 × 861 and the minimum 560 × 600. The native smoke script also verifies actual
bundled WebView image loading, including every manufactured entry. Screenshots and
both the complete and manufactured-only contact sheets are saved under
`docs/artwork-previews/materials/`; actual Windows screenshots remain under
`docs/screenshots/materials-surface-native/`.

The updated isolated installer is `0.4.0-preview.3`. It uses the existing Materials
preview identity/data directory. Production remains `0.3.2`; no public release,
automatic update feed change or merge into master is part of this artwork update.
