# Anaconda Mk II support — 2026-10-23

The Anaconda Mk II is a separate hull, identified by Frontier journal symbol `AnacondaMkII` / `anacondamkii`, numeric ID `129046025`. It uses its own artwork and fitting record throughout the Commander banner, fleet, build planner, saved builds and model viewer. The original Anaconda retains its existing entry. The development preview also supports this hull in its Explorer strip; Explorer itself is excluded from stable v0.9.1.

## Catalogue and loadouts

The supplemental record in `data/ship-catalog-updates.json` is applied to `data/catalog.json` by `scripts/apply-ship-catalog-updates.mjs`, including when `scripts/compile-catalog.mjs` regenerates the baseline. Native catalogue tools and the frontend consume the same result. Source response version/hash and provenance are retained with the supplement; see `data/SHIP-CATALOG-NOTICES.md` for rights and limitations.

- Faulcon DeLacy; large pad; 940 t bare hull; four crew.
- Core maximum sizes: PP 8, thrusters 7, FSD 8, life support 5, distributor 8, sensors 8, tank 6 (64 t stock main fuel). Reserve fuel 1.08 t.
- One huge, four large and two small hardpoints; eight utility mounts. The third and fourth large hardpoints also accept the Mining Volley Repeater.
- Ordinary optionals: 8, 7, 7, 5, 5, 5, 4, 4, 3, 2, 1. Additional dedicated `Cargo01` size 6, two size-5 military compartments and approach suite. Journal numbering excludes the reserved slots.
- Size-6 6D Mk II Cargo Rack: 96 t, restricted to a compatible cargo compartment. Size-7/8 racks remain too large for this hull's dedicated compartment. Ordinary cargo racks and fuel tanks are also allowed in `Cargo01`.
- Six armour finishes: zero-mass stock Lightweight Alloy; Mk II Ablative Lightweight, Reinforced, Military Grade, Mirrored and Reactive variants. Their journal identifiers, names, masses, prices and modifiers remain distinct through SLEF imports/exports. No positional five-finish assumption.
- Mk II Vessel Hangars, sizes 5/6/7, are recognised with their verified hull restrictions. A ship-specific module cannot be fitted to an unrelated hull merely because its size matches.

Bare-hull speed/boost values are 190/250 m/s, base shield coefficient 450, base armour 745. These are calculation inputs, not fitted telemetry: the independently published stock shield is about 403 MJ, and stock alloy yields 1,341 armour. Live shield, DPS and jump range still depend on recorded fitted modules and their evidence. Missing observations stay unavailable.

Catalogue list retail value is 384,958,850 Cr; bare hull 372,041,780 Cr. These are before discounts and do not imply general credit unlock availability: Frontier currently lists ARX early access. Unknown entitlement tokens, heat, acceleration and mass-lock values have not been guessed.

## Offline artwork

- `public/ships/artwork/anacondamkii.webp`: built-in image generation tool; 2172 × 724; 268,308 bytes.
- `public/ships/photos/anacondamkii.webp`: Frontier's current landing-pad reference; 164,544 bytes.
- `public/ships/anacondamkii.svg`: matching upstream hull illustration, with preserved licence notices.

`data/ship-artwork.json` records the full prompt, original/output hashes, source photograph, generation date and visual review. `ship-artwork-index.json` and `ship-media.json` select the assets automatically from the active journal hull. No runtime image download is required. The viewer retains its 30-second hull/photo alternation and local GLB/STL import; no new interactive 3D mesh is bundled.

The generated illustration preserves the forked nose, recessed centreline, raised aft cockpit, broad rear shoulders and dark graphite paint of Frontier's reference, using the existing amber industrial hangar style. It is illustrative artwork and does not claim the Commander's live paint job or exact fitted weapons.

## Validation

- TypeScript and production-style preview frontend build passed.
- Original development-branch validation: 389 frontend tests in 51 files and 66 Rust tests passed, including the separate exploration preview.
- Stable Anaconda-only v0.9.1 validation: 369 frontend tests in 50 files, 56 Rust tests and 11 focused browser tests passed. Its packaged native checks cover Mk II recognition, correct shield capacity and artwork, ship switching, restart, unchanged journal files and the absence of Explorer navigation.
- Existing Ships & Builds browser suite: 8 passed; focused Anaconda Mk II browser flow passed, including live switching to another hull and back, six bulkhead choices, restricted cargo fitting and decoded local images.
- Browser captures at actual client sizes 1184 × 921, 1064 × 921 and 1904 × 1041 are in `.tools/anaconda-mkii/screenshots/`. They represent the established 1200 × 960, 1080 × 960 and 1920 × 1080 Windows arrangements after borders/chrome. No horizontal overflow was observed. These are browser client captures, not new native installer screenshots.
- Bundling retains the existing Vite large-chunk advisory. The initial feature commit did not publish a release; subsequent stable publication is recorded in `RELEASE-0.9.1.md` and its verification receipts.
