# Commodities guide · 2.0.4

## Find an offer

Choose Buy to find stock for purchase or Sell to find buyers. Enter the reference system, commodity, radius, cargo quantity, minimum volume and maximum age. Use landing pad and planetary options appropriate for the ship. Select Search Markets. Results use the commander's trading direction. Empty results do not prove the market does not exist.

Local Only uses a current matching docked Market.json snapshot. Spansh and EDData require their respective permissions. Automatic tries eligible providers in order. Combined requires both and compares reports. Quick, Balanced and Deep allow up to 1, 5 and 20 Spansh pages. EDData returns one bounded response. Search details explains coverage and failures. Cancel keeps completed pages. Refresh and retry respect the existing provider limits.

## Read the evidence

Open Market intelligence below the Buy or Sell toolbar. Select a station. Observation age comes from the source timestamp even on a cache hit. The search maximum excludes expired results. Quality separately flags recent, usable, stale, uncertain or locally verified evidence. Check the ID, required and reported pad, supply, demand, provider and partial-search flag. A high price can still carry a warning.

Provider comparison shows the selected report and differences from the other sources. Each percentage uses the other source's price as the reference. Different observation times can explain changes. Zero or missing prices are unavailable.

On Sell compare highest price, full-load revenue, lowest exposure, closest, freshest, balanced and historical alternatives. At 512 t against 2,048 t the load is 25% of demand and demand covers four loads. Treat the band as advice. Gross revenue covers only the reported sellable quantity. Confirm the price before selling. In Alternatives supply a jump range and optionally a unit cost to compare extra distance, minimum jumps and margins.

## History, verification and storage

In Settings → Providers & Privacy → Market intelligence enable recording if you want to retain authorized observations locally. It starts off. Select 7, 30, 90 or 180 days. Usage estimates payload size. A reset arrow restores one control. Disabling recording stops additions. Clear market history requires confirmation and only clears the selected profile. Shortening retention removes older observations.

Open the drawer and choose a period, custom UTC dates, a station or area, and a provider. Switch between Buy, Sell, Supply and Demand. Hover or focus a dot for its original time, value and source. Blank intervals have no inferred values. An area uses the latest report per station. At least two samples are needed. Narrow dates when the 10,000-record warning appears. Old reports can be explored offline and cannot create an available offer.

Enable docked comparisons before visiting the destination. Open the in-game commodity market to refresh Market.json. A valid matching snapshot can compare earlier stored external reports with the local quote. Expand Docked comparisons, choose a time bucket or provider and review sample count and elapsed time. The difference threshold controls the caution flag, tolerance and optional notices. Arrival alerts must also be on. These samples depend on where and when you travel.

Use the recent and preferred age controls to tune quality. The exposure toggle controls the advisory display. The three percentage limits must increase. Preferred coverage sets the point at which the balanced score stops rewarding extra demand. Select a preferred ranking. The drawer displays its fallback when no qualifying buyer exists.

## Cargo, routes and alerts

In My Cargo choose Value all cargo or value an individual item. Review restricted and partial loads and unknown acquisition cost separately. Trade Routes combines eligible source and destination observations. Enter hold and budget constraints, compare gross margin, ROI and distance, then refresh both endpoints before using a saved route. A straight-line estimate does not plot the journey.

Save a search, then open Market Alerts. Set a selling floor or buying ceiling, minimum demand or supply and interval. Additional conditions include age, distance, cargo size, full load, return after explicit zero availability, price movement and provider disagreement. Selling rules also support revenue, coverage and margin with an entered unit cost. Disagreement needs another stored source. Change rules need a prior check. Enable scheduled checks and the global monitoring setting. Notices respect arrival preferences and the configured cooldown in minutes. Checks stop when FrameShift closes.

## Export

Search details exports the existing JSON diagnostics. For selected observations, recommendations, comparisons, verification and statistics, set the commodity, station, source and dates in Market intelligence and choose CSV, JSON or TXT. Files are created locally. The drawer exports its loaded subset. Use smaller windows for long histories. Keep exported market and travel information private.
