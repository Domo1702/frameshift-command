# Provider comparisons and docked verification

Compare the same commodity, location, environment and side. The current search uses the latest eligible whole observation after Phase 2 reconciliation, preferring local on a timestamp tie. A missing ID can use the existing location fallback for a display comparison. Persistent docked verification requires the matching positive market ID and both names.

For each newly inserted local snapshot, link the latest earlier report from each of Spansh and EDData already recorded and retrieved by that observation time. Links are fixed to immutable row IDs, so rereading cached data does not revise the comparison. A newer report is never applied retrospectively. Pruning removes access to expired evidence. Actual commander transactions do not enter these comparisons.

Signed difference equals selected or docked price minus the comparison price. Divide by the positive comparison price and multiply by 100. At 285,000 and 272,000 Cr/t this gives −13,000 Cr/t and −4.56%. Absolute percentage bands are below 2%, 2–under 5%, 5–under 10%, and 10% or more. Unavailable or zero quotes do not enter monetary medians. Supply and demand changes use new minus previous. Time is the elapsed observation interval.

Filter by station, provider, commodity, dates and age. Buckets start at 0, 0.5, 2, 6, 12 and 24 hours. Statistics include pair count, unavailable and nonzero differences, median absolute Cr/t and percentage, maximum absolute Cr/t, mean elapsed hours and the share within the selected threshold. The drawer lists up to 30 comparisons. Export includes matching loaded pairs. A small or self-selected sample cannot establish universal provider accuracy. Travel time, shared feeds and genuine movement can explain disagreement.

Optional notices use the existing arrival preference and one cooldown per profile in the current session. A duplicated observation cannot trigger another inserted comparison. No provider is contacted when docking.
