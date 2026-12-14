# Copperhead support — 2026-12-13

The Copperhead is a medium-pad hull. Its Frontier journal symbol is `MediumSmuggler01` / `mediumsmuggler01`, and its numeric ID is `129051870`. For now Frontier sells it for ARX only, not for credits. Before this change, a commander flying one found no catalogue hull for it: their fleet, recorded drafts, saved builds and SLEF import treated it as unsupported or fell back to another hull. The catalogue key is now the journal symbol, `mediumsmuggler01`, like `anacondamkii`.

## Catalogue and loadouts

`data/ship-catalog-updates.json` holds the Copperhead record. `scripts/apply-ship-catalog-updates.mjs` applies it to `data/catalog.json`, as it does for the Anaconda Mk II. Sources and rights are in `data/SHIP-CATALOG-NOTICES.md`.

- 280 t bare hull; three crew; reserve fuel 0.63 t; speed and boost 270/400 m/s; base shield 220; base armour 215; hardness 55; heat capacity 460.
- Core maximum sizes: power plant 6, thrusters 6, FSD 5, life support 4, distributor 7, sensors 6, fuel tank 5.
- Two large and four medium hardpoints, and four utility mounts.
- Optional internals 6, 6, 5, 5, 5, 5, 4, 4, 2, 1, plus the planetary approach suite. The journal numbers them `Slot01_Size6` to `Slot10_Size1`.
- Mk II Cargo Racks go only in `Slot02_Size6` and `Slot03_Size5`; a size-5 rack fits either (confirmed in game). Both slots still take ordinary modules. The catalogue marks them with `internalAllowances`, which the build planner's `compatible` check reads. EDSY lets every slot take the racks. The game does not: in-game outfitting offers them in exactly one size-6 and one size-5 slot.
- Five bulkheads (Lightweight, Reinforced, Military Grade, Mirrored, Reactive), with the Copperhead's own masses and prices.
- The Emissions Sink Stabiliser goes only in `Slot09_Size2` (confirmed in game), also through `internalAllowances`.
- New modules: the size-5 Mk II Cargo Rack (48 t), and the Manifest Scan Neutraliser and Emissions Sink Stabiliser, both for the Copperhead only. Also the Scanner Scrambler, a utility any hull may fit.

Not modelled: acceleration, mass lock, and what the new modules do (scan neutralising, scrambling, silent-running stabilisation). The planner counts their mass, power and cost only.

## Verification against the game

The commander's first Copperhead Loadout gave UnladenMass 543.3 t, CargoCapacity 288 t and MaxJumpRange 24.71 ly, with no engineering. The recorded draft of it maps every module without a warning. The planner gives 543.3 t, 288 t, and 24.68 ly on one jump's fuel; the gap is the 0.63 t reserve, which the planner counts and the game's figure leaves out. A later engineered Loadout (568.0 t, 128 t) also matches. `src/lib/copperhead.test.ts` covers these, along with slot numbering, the Mk II rack slots, the hull-only modules and SLEF round trips of all five bulkheads.

## Artwork

None is bundled yet. The commander banner, Ships Studio and combat views show their neutral "unavailable" placeholder, never another ship's picture. The artwork coverage tests name the Copperhead as awaiting artwork. When artwork arrives, add it to `ship-artwork-index.json`, `ship-artwork.json`, `ship-media.json` and `combat-ship-art.json`, then take it off the `awaitingArtwork` lists in `src/lib/ship-artwork.test.ts` and `src/components/CombatShipArt.test.tsx`.
