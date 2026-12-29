# Comparing buyers

Phase 2 filters for identity, freshness, demand, positive price, pad, access, range, planetary preference and minimum volume first. Invalid, stale or unavailable rows cannot become eligible through history. The existing result table and Search details retain their own sorting and rejection diagnostics.

For eligible sellers' destinations, price ranks Cr/t even for partial bids. Full load maximizes revenue among stations covering all tonnes. Lowest exposure maximizes coverage among those stations. Closest minimizes straight-line LY, freshest minimizes observation age. Historical comparison maximizes percentage above the same station's median of earlier loaded sell observations, requiring at least two earlier samples. A preferred category without a candidate falls back to Balanced. Stable ID order resolves equal scores.

Balanced score = demand-limited gross Cr × min(1, coverage / preferred coverage) ÷ (1 + LY / 100 + hours / 24 + D + Q). D is 1 at or above the configured absolute discrepancy threshold, otherwise 0. Q is 0.5 for caution, stale or unverified, otherwise 0. The score is a sorting aid. It is never a payment.

Quality considers valid identity, source, age, access and completeness independently of revenue. Missing IDs, partial coverage, a flagged conflict or uncertain pad or volume cause caution. The preferred age can flag a report as stale even if the search accepts it. Local evidence is verified only for a valid current snapshot. The recent cutoff separates recent from usable reports.

At 512 t, 300,000 Cr/t with demand 600 gives 153,600,000 Cr and 1.17× coverage. A bid of 285,000 with demand 10,000 gives 145,920,000 Cr and 19.53× coverage. Both remain visible. Different priorities can select different buyers.

Alternatives compare with the current selected buyer, or the recommendation if none. Additional revenue and LY are signed differences. Minimum jumps use ceil(distance / positive jump range) per destination. Rates require a positive extra distance or jump count. A common cost per tonne allows margin comparison even when quantities differ. Example totals of 140 million and 145 million Cr at 25 and 120 LY give +5 million Cr for +95 LY. No plotted route, duration or hourly rate is inferred.
