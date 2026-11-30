# Tactical HUD Phase 2 — Mining Intelligence

Open **Tactical HUD → Mining Intelligence** in FrameShift Command Preview. Use **Overview** to start a trip, or enable auto-start in a mining profile. **Scans**, **Cargo**, **Trips**, **Profiles**, and **Diagnostics** expose the evidence behind the overlay. The Layout editor retains independent placement, scale, opacity, tilt and twist for the prospector advisory. The existing HUD visibility rules apply even while the trip is being recorded.

## Source audit

| Source | Classification and use | Limits |
| --- | --- | --- |
| `ProspectedAsteroid` | A reported scan. Includes valid percentages from `Materials[].Proportion`, optional `Content`, `MotherlodeMaterial`, and `Remaining`. | A scan event identifies one report. Its identity does not establish a unique rock, target lock, position, yield in tonnes or a live depletion reading. |
| `Loadout.CargoCapacity` | Last reported hold capacity for the active ship ID. | A missing loadout leaves capacity unknown. |
| Complete ship `Cargo` or `Cargo.json` | Reported inventory, including limpets, mission cargo and stolen counts when provided. Free space and utilization are derived from the loadout and inventory. | An inventory change invalidates the current quantities until the next complete snapshot. Partial headers, SRV cargo, and a mismatching total cannot substitute for a ship snapshot. |
| `LaunchDrone`, `BuyDrones`, `SellDrones`, `Synthesis` | Journal counts launches by role and records reported purchases, sales and cost. Limpet synthesis is counted as an event. | Launch counts do not establish active collectors, remaining lifetimes or a stock delta in an unreconciled hold. |
| `MiningRefined`, `AsteroidCracked` | Recorded refinery output and crack events. Each refinery event records one tonne of its named commodity. | A refinement never amends the authoritative cargo snapshot. Scan and crack counts count events, independently of unique physical asteroids. |
| `Market.json`, `MarketSell`, manual quote | Cached station sell price with demand when reported, recorded sale unit price, or a manually saved Mining Estimates price. | Estimates enforce age and known demand. A previous sale is a price reference, and demand at a snapshot is not execution assurance. Quotes carry source and observation time. Caller-provided or external quotes with unverified game mode are excluded. |

[Frontier Player Journal reference](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf) · [Community journal event reference](https://elite-journal.readthedocs.io/en/latest/)

## Recording and recommendations

- The prospector panel displays the last valid scan for up to 20 minutes. Travel, ship changes, session changes and an explicit clear invalidate the visible result. The inspector retains up to 200 recent scans per Commander. The order is concentration descending.
- Laser thresholds compare reported concentration and remaining content. Core rules use the reported motherlode. Surface, subsurface and generic profiles record applicable events and expose missing deposit detail. The thresholds are settings for the Commander, and the inspector explains the result and any inventory limitation.
- Trips survive travel and docking. A trip can be active, paused, awaiting sale, interrupted or completed. Startup and shutdown boundaries, ship replacement and destruction can interrupt recording. Resuming requires the trip's ship. The trip keeps a copy of the starting profile. Tracked mining time accumulates between qualifying observations in one context within the configured inactivity gap. Rates appear after the configured minimum observed duration.
- Cargo and total trip production receive separate estimates. Trip totals remain after sale; carrying or buying an overlapping commodity, gaps in attribution, and unexplained transfers make sale attribution uncertain. Recorded margin can account for attributable revenue and logged limpet purchases. Other operating costs are outside that margin. Trip data and the 50 most recent completed trips persist with the Commander. The inspector exports individual trips as JSON, CSV, or plain text.
- Diagnostics replays cover laser and core mining, low and depleted scans, repeated reports, cargo changes, mixed stock, partial sales, stale prices, pausing, duplicates and ship loss. Each replay runs in temporary in-memory state.
- The trip inspector includes observed production samples, concentration bands, and scan outcome counts. Scan history supports text, mineral, recommendation and trip filters, and can sort by reported concentration.

## IPC and future integration

`tactical_hud_production` and the existing revisioned `tactical-hud-production` notification carry the compact mining view with the scan, recommendation, cargo and session summary. `tactical_hud_mining` retrieves the detailed live Commander view on demand. `tactical_hud_mining_control` persists validated profile and trip commands transactionally. `tactical_hud_mining_replay` returns fixture evidence independently of live state. These desktop commands use the existing bridge. The renderer receives composed card imagery and the existing private overlay protocol.

A future Elite Intel adapter can expose read-only queries for the latest observed scan, explanation, cargo report, current trip, or recent completed trips. Query scope should be explicit by Commander. Carry observation times, estimate provenance and partial-data indicators through that adapter. Trip controls remain local user actions. Future VR presentation can consume the same compact read-only model and existing panel geometry. Preview builds carry the established FrameShift Command Preview identity.

## Acceptance boundaries

Testing the journal fixture verifies the application and renderer path with a controlled game stand-in. Windows and Linux Proton gameplay acceptance requires a real mining trip covering scan replacement, rock and instance transitions, inventory reconciliation, purchase and sale, and recovery across game sessions. The phase uses existing artwork, fonts, dependencies and a read-only input path. [Existing HUD licensing inventory](LICENSING.md)
