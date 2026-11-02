# Guardian and Thargoid inventory

Combined Preview **0.12.0-preview.3**, on `preview`. Stable Master and the public updater remain v0.11.1.

The journal already records the owned quantities. Previously special materials showed an ambiguous `quantity / ?` because their storage limits were deliberately unverified. The catalogue-only grid also omitted newer Thargoid materials entirely.

Tiles now show **17 owned**, with **limit unverified** separately. Details and collection notices use the same distinction. The grid includes valid journal-recorded Raw, Manufactured and Encoded items even when the bundled catalogue does not contain their symbols. Guardian/ancient and Thargoid symbols keep their separate rows; recorded localized names are preferred for new materials. This requires no network request or journal changes.

Catalogue materials retain their known grades. Journal-only items show **G?**, remain searchable/favoritable, and appear with **All** grades selected. No grade, storage limit, trade ratio or free-space percentage is invented. Unknown stock remains unknown; a complete category snapshot establishes zero for absent catalogue items. Inventory is derived independently from the selected Commander/replay state and changes with subsequent material collection and discard events.

## Validation

- TypeScript validation passed.
- 705 frontend tests passed, including new symbol normalization, journal-only stock, zero/unknown quantities, filters and pickup-name checks.
- 10 focused browser tests passed across the material inventory, source modal and workspace polish checks. The new test covers live count changes, Commander isolation, unknown-grade details, disabled trading for uncatalogued items, and 1064/544-pixel viewports. Its initial failure was a synthetic fixture using the wrong Alpha Obelisk symbol; the corrected fixture passed.
- Packaged Windows acceptance and installer fingerprint: [native receipt](material-inventory-native.json). Synthetic journal data only; real gameplay remains user acceptance.

![Owned Guardian and Thargoid quantities](screenshots/material-inventory-owned-1064.png)

## Install

Close Preview and run `.tools/preview/delivery/FrameShift Command Preview_0.12.0-preview.3_x64-setup.exe`. This updates the existing combined Preview identity and retains its own data. It does not install a production update or publish anything. No production database is copied or edited.

Limits for special and uncatalogued materials remain unverified. This change fixes visibility of owned counts, rather than guessing capacity from rarity.
