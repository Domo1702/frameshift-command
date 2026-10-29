> Promoted to stable v0.10.7 with user release authorisation. See [stable acceptance](RELEASE-0.10.7.md). The Preview evidence below describes the original test build.

# Workspace polish — combined Preview 0.10.7.2

This update stays on the shared private `preview` branch and retains the preceding Exobiology condition audit. Stable Master/public remains v0.10.6.

## System Search: Outfitting

The integrated catalogue now uses consistent navy panels, orange headings, aligned filters and compact module/seller rows. System Copy, station details, seller reports, paginated searches, refresh and source dates remain available. Repeated retrieval/access explanations are under a source-details disclosure; stock observation dates remain visible. Narrow layouts retain the module's readable size/rating name, mass, power and base cost alongside seller actions. Existing provider consent, exact module identity and reported-stock limits are unchanged.

## Missions

Missions now has a cinematic header, a compact filter panel, consistent mission/status rows and a collapsible destination planner. Narrow windows show labelled cards. Search, Destination/Type grouping, history, actual status/expiry, source records, EDSM coordinate consent and stop ordering are retained. Missing rewards stay unknown. No mission-board offers or automated game actions are introduced.

## Materials

Every category uses the same responsive square-card geometry, with the material grade above its icon. Guardian and Thargoid materials occupy distinct rows and can be selected independently in the Family filter. They remain separate in alphabetical view too. This is display grouping: the catalogue's `None` family and unknown special-material storage limits remain intact. Legacy saved `None` filters still select all special materials. Existing quantities, grade/stock/build filters, watchlist, trade planner, details, source locations and surface targets are preserved. Long names retain their full accessible label and tooltip.

## Rare commodities

The Goods type control offers All, Rare and Standard commodities. The bundled catalogue adds 142 rare goods from [EDCD's rare commodity identifiers](https://github.com/EDCD/FDevIDs/blob/master/rare_commodity.csv), retrieved 29 October 2026. [Snapshot provenance](../data/rare-commodities-source.json) records the source and content hash. Names and identifiers are shared by the frontend and Rust search validation; journal cargo/market symbols also resolve to readable rare-good names.

Rare goods use the existing Buy/Sell search, provider consent, stock, freshness, landing-pad and distance filters. The selected type and commodity persist per Commander/replay scope. A rare-goods listing or historic origin market ID is not evidence of current availability. Allocations, prices, stock, distance-based value changes and legality are not invented. Some rare goods may lack community reports; the source and empty/error states remain explicit. “Rare Artwork” salvage is not classified as a rare trade commodity.

## Verification

See [acceptance receipt](workspace-polish-verification.json) for the final build/test results. Browser checks use synthetic data and cover desktop, the 1080 × 960 arrangement's 1064 × 921 client area, narrow portrait and minimum widths. They check uniform squares, grade placement, separate alien rows, filter persistence, mission history/planning, rare-goods search, and outfitting Copy/seller dialogs. The existing artwork, material source/target, market and System Search regressions are retained.

Actual implementation captures: [Outfitting](screenshots/workspace-polish/outfitting-1064.png), [Missions](screenshots/workspace-polish/missions-1064.png), [Manufactured](screenshots/workspace-polish/materials-manufactured-1064.png), [Encoded](screenshots/workspace-polish/materials-encoded-1064.png), [Rare goods](screenshots/workspace-polish/rare-commodities-1064.png). Prices and Commander data in captures are synthetic QA fixtures.

The combined Preview installer uses the existing `com.frameshift.command.preview` identity and separate Preview storage. Production update installation remains disabled. It has not been installed automatically, merged into Master or published publicly. Journals remain read-only.
