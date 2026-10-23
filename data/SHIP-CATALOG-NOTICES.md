# Supplemental ship catalogue

`ship-catalog-updates.json` adds Anaconda Mk II to the separately pinned Coriolis catalogue. `scripts/apply-ship-catalog-updates.mjs` reapplies the additions when the catalogue is compiled. Existing hulls keep their existing numbers.

Elite Dangerous ship designs, identifiers and game statistics remain the property of Frontier Developments plc. Frontier's [media usage rules](https://forums.frontier.co.uk/threads/elite-dangerous-media-usage-rules.510879/) apply; these are not represented as MIT-licensed game data. FrameShift Command is not endorsed by Frontier.

The Anaconda Mk II record, its six bulkhead choices, size-6 Mk II Cargo Rack and Mk II Vessel Hangars were transcribed from [EDSY's public catalogue](https://edsy.org/eddb.js), version `424029902`, retrieved 2026-10-23. The exact response SHA-256 is recorded in `ship-catalog-updates.json`. EDSY is by taleden, copyright 2015–2025, and publishes its code/design under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), while retaining Frontier ownership of game assets and logic. No EDSY implementation code is imported here. Preserve these notices when redistributing the supplemental data.

The journal symbol and restricted slot mappings were cross-checked with [Elite Dangerous Almanac](https://github.com/Elite-Dangerous-Almanac/Almanac-Core/tree/5c9479ad5934b5c20b53c095566ec3cfe106466a), revision `5c9479ad5934b5c20b53c095566ec3cfe106466a`. Its own source notes still call the observation unreleased. Consequently, its additional heat, mass-lock and acceleration figures are not asserted here as release-verified values. The ship's release, name and visual reference are verified against [Frontier's current ship page](https://www.elitedangerous.com/store/ships/anaconda-mk-ii).

`shipyard.csv` and `outfitting.csv` retain the EDCD FDevIDs baseline. The appended Anaconda Mk II, its bulkheads and size-6 cargo rack identities come from the EDSY snapshot above, as FDevIDs does not yet include them. Unknown entitlement identifiers are left empty.

The hull illustration is the Almanac's `assets/ships/AnacondaMkII/illustration.svg` at that revision. Its MIT copyright/permission notice is preserved in `public/ships/UPSTREAM-LICENSE.txt`; its game design remains Frontier's. Cinematic artwork and reference-photo notices are in `public/ships/artwork/NOTICES.md` and `public/ships/photos/NOTICES.md`.
