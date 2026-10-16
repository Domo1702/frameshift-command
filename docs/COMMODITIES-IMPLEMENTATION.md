# Commodities integration

Private feature branch `codex/commodities-market-integration`, based on verified 0.5.0 master `45e3e6d`. No production publication or merge is included.

## Reference mapping

The supplied 1448 × 1086 image is the locked visual baseline. Existing top bar and collapsible sidebar remain; sidebar groups follow Galaxy Intelligence, Operations and Utilities. The main workspace contains an artwork header, four tabs, one compact filter toolbar, a dominant market table, and three lower columns: docked market, mining buyers, route planner with AI immediately below. At smaller widths the same regions scroll/wrap without shrinking numeric text indiscriminately.

Components: `CommoditiesPage` owns the workspace, `MarketResults` the paginated/sortable table, `DockedMarket` local station records, `MiningBuyers` shared search results, `TradeRouteCard` constrained estimates, `MarketAssistant` optional grounded answers, and `MarketAlerts` saved searches. Shared typed market logic supplies all views; the existing commander snapshot remains authoritative.

## Provider contracts

Spansh station searches are the initial adapter. A captured public response confirms `market[].buy_price` is the commander's purchase price, `sell_price` is their sale price, with `supply`, `demand` and station `market_updated_at`. Retrieval timestamps are separate. Results are validated again locally rather than trusting that all upstream filters were applied.

EDData's documented nearby imports/exports support radii through 500 LY. Its documented `CommodityOrder` contains `buyPrice`, `sellPrice`, `stock`, `demand`, `updatedAt`, station/system identifiers and coordinates. Public endpoint probing returned HTTP 522 during initial inspection; this must be reported as provider unavailability, never populated with invented results. Explicit EDData consent is separate from Spansh consent. Source: https://github.com/EDDataAPI/eddata-api and its `openapi.yml`.

EDDN is not subscribed directly. Inara website search is not scraped. FDevIDs commodity identifiers are bundled from https://github.com/EDCD/FDevIDs/blob/master/commodity.csv with attribution; these are identifiers, not market prices.

## Safety and estimates

Market queries are read-only. Local journal Market.json and Cargo.json remain profile scoped; stale station records are not presented as a currently docked market. Cached reports carry actual source observation time and do not reset freshness on retrieval. Routes constrain tonnes by cargo, budget, supply and demand. Displayed distances are straight-line distances; a lower-bound jump count is never described as a plotted route. Cargo costs without complete journal evidence remain unknown. No guaranteed revenue, fictional price trend or unsupported game action is shown.

Original artwork preservation is checked using `scripts/dashboard-assets.mjs`. New screenshots and private preview evidence belong in their own directories.
