# Live operations: source-to-UI feasibility — 1 November 2026

Inspected baseline: `2b4779a`, private `preview`; stable/public v0.11.0.
Implementation remains Preview-only. The supplied cockpit images are layout
references, not telemetry evidence.

| Cockpit information | Supported source | UI interpretation |
|---|---|---|
| Composition, content, motherlode, remaining | ProspectedAsteroid | Last reported snapshot, percentages as supplied; no synthetic Other, identifiers or deposits |
| Completed refinery units | MiningRefined | One converted cargo unit per event; separate from cargo pickup and inventory reconciliation |
| Cracked asteroids / collected cargo | AsteroidCracked / CollectCargo | Actual event counts; no inferred fragments or mined provenance for unrelated cargo |
| Current cargo / limpets | Ship Cargo.json inventory and existing cargo projection | Recorded inventory for matching ship; controller capacity is not active limpets |
| Fuel, pips, firegroup, hardpoints, shield/heat/danger flags | Existing Status.json watcher | Fresh matching Commander/ship/session/system only; pips divided by two |
| Own hull | HullDamage or Loadout.HullHealth | Last reported fraction with timestamp; never interpolated |
| Target detail | ShipTargeted (stage 0–3) | Stage-gated snapshot; clear on lock loss, transitions or stale context |
| Bounty / bonds / redemption | Bounty.TotalReward, FactionKillBond.Reward, RedeemVoucher | Awards and redemptions separate; no automatic kill total from reward events |
| Confirmed PvP / own loss | PVPKill / Died | Separate explicit counters; no generic credited-NPC-kill assumption |
| Cargo valuation | Recorded market SellPrice/MeanPrice or explicit dated quote/manual price | Names normalized; limpets excluded; partial/historical estimates labelled. Preview 0.12.0-preview.2 adds explicit refresh/manual inputs. |
| Estimated collectors | LaunchDrone Collection plus controller capacity/lifetime references | Timed estimate, not a live exact count; early destruction and one-shot losses are not observable. |
| Actual heat %, refinery bins, live active collector count, continuous own shield %, complete contacts/range | Not supplied by supported files | Unavailable; use flags/event history/configured modules instead |

Reuse `journal.rs` companion handling, `GalaxyState`/SQLite projection and stream
publication; no extra watcher, memory access, OCR or game injection. Reuse ship
artwork, module/commodity names, settings/preferences and the existing single
Windows/Kokoro speech scheduler. Session summaries/history are bounded and
Commander/Live/Legacy/replay scoped. Auto-start/reset controls must survive replay
and projection rebuilds without counting imported history as fresh notifications.

The existing MiningOperations searches and market handoffs remain under Locations.
Live Mining is a new internal view; Combat Operations is a new Operations entry.
Cockpit-specific notification/speech eligibility is opt-in and must not create a
fourth dashboard discovery panel or change current voice assignments/routing.

Primary source: [Frontier Player Journal v37, combat/trade/status sections](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf).
The manual's heading misspells ShipTargeted as ShipTargetted; the actual journal
event uses ShipTargeted. CollectCargo reports a cargo pickup, not refinery fragments.
Status has an overheating flag, not a continuous ship temperature field. Ring and
reserve values require matching recorded body/ring context; unknown stays unknown.
