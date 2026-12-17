# Tactical HUD Phase 4 — Combat Intelligence

Open **Settings → Tactical HUD → Combat Intelligence**. The inspector shows defensive status, target history, combat missions, reward accounting, sessions, the last loadout, profiles and diagnostics. Choose **Combat** as the live HUD activity to use the target, defensive and mission/session panels in play. **Adjust Combat HUD layout** opens the shared layout editor. Panel position, scale, opacity, tilt and twist are saved through the existing layout settings.

## Telemetry and display

| Evidence | Source and what the app shows |
| --- | --- |
| Target acquired | `ShipTargeted` lock and type are snapshots. The journal's historical `ShipTargetted` spelling is accepted. |
| Scan stage 1 | Reads pilot and rank when supplied. Pilot names in the target history are opt-in. |
| Scan stage 2 | Reads target shield and hull percentage at that observation. |
| Scan stage 3 | Reads reported faction, legal status, bounty, selected subsystem and health, and power affiliation when supplied. The decoder accepts `Subsystem` and `SubSystem`. |
| Target change | Each observation replaces all fields. Lock loss, ship or vehicle changes, travel, docking, and session boundaries clear the displayed target. A matching ship type or pilot name never carries evidence forward. |
| Freshness | Age follows the corrected game clock. The default 20-second display window can be changed to 5–120 seconds. Optional older values carry a stale label. The source fact expires at ten minutes even with that option enabled. |
| Own ship | The cockpit reading uses the newest appropriate `ShieldState` and validated Status state. Hull is the last `HullDamage` or `Loadout` report, with no numerical estimate from repair alone. Fighter hull is separate. |
| Power | A valid main-ship `Pips` allocation is three integers in `[SYS, ENG, WEP]` order, each 0–8 and totalling 12 half-pips. Values are divided by two for display. Fire group, hardpoints, flight assist, danger, silent running, heat/fuel warnings, and FSD state use contextual Status fields. |
| Interdiction and crew | The in-progress flag comes from Status. Journal outcome notices distinguish submission, forced drop and confirmed escape. Wing membership comes from `WingJoin`, `WingAdd` and `WingLeave`. Fighter launch, dock, destruction, damage and vehicle switches keep separate context. |
| Unavailable | Enemy range, location and direction, live target damage, own shield charge, capacitor charge, opponent intentions and exact contribution to wing objectives have no verified source. |

Frontier v37 is the latest official manual located for this audit. Its target section uses the older event and subsystem spelling. Eighty recent real journals were read without modification. The aggregate audit found 3,210 target events, including 476 unlocks and all four documented stages. The 575 stage-3 subsystem observations used `Subsystem` and `SubsystemHealth`. It also found 81 shield transitions, 22 hull reports, 658 attack reports, 200 bounties, 32 faction bonds, and 13 combat voucher redemptions. No journal contents or identifiers are included in this report. [Frontier Player Journal v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf) · [Combat reference](https://elite-journal.readthedocs.io/en/latest/Combat.html) · [Status reference](https://elite-journal.readthedocs.io/en/latest/Status%20File.html) · [Station services](https://elite-journal.readthedocs.io/en/latest/Station%20Services.html) · [Other events](https://elite-journal.readthedocs.io/en/latest/Other%20Events.html) · [Additional schema reference](https://doc.elitedangereuse.fr/)

## Rewards and missions

- **Bounties and bonds earned** come from `Bounty`, `FactionKillBond`, or `CapShipBond`. A value reported on a scanned target stays on the target panel. The ledger records known award totals even when individual shares are missing.
- **Net credits received** come from combat `RedeemVoucher.Amount`. Matching requires a compatible voucher type, complete faction amounts, and sufficient known claims. A brokered or ambiguous sale records the cash separately and removes confidence in the outstanding balance. Death records outstanding exposure as uncertain. The journal does not prove which vouchers were lost, kept or later recovered. Recorded mission payments and session expenses appear separately and are included in recorded net cash flow.
- **Combat missions** use the existing journal lifecycle by `MissionID`. The overlay selects the active combat mission with the earliest reported expiry. An automatic estimate advances only for a single eligible solo pirate massacre mission with a known count, matching target faction and recorded system. Overlap, wing assignments and missing requirements withhold automatic attribution. Real records from massacre and wing missions sometimes omit the required count and target evidence. The estimator never marks an objective completed. **Record checked count** retains a manually observed count and timestamp separately from the estimate. The current mission outcome comes from journal evidence.
- **Sessions** reuse Operations start/stop, automatic start policy, completed summaries and travel continuity. The ledger and session summaries can be exported to JSON from the **Reward ledger**. Recorded net cash flow is an incomplete account from imported data. An award is not treated as cash received.

## Settings and warnings

**Profiles** offers Balanced, Defensive flight, Bounty hunting, Conflict zone and Combat missions. Save a configuration under a name to keep it. Load it and save under a different name to make a copy. Saved profiles can be loaded, edited, deleted or reset to defaults. Profiles are Commander-scoped. The controls cover scan age, target health and reported bounty, wing status, pip allocation, mission strip, pilot names and thresholds. Layout visibility and notification category, duration, cooldown, privacy and critical-only settings are still available in their existing HUD tabs.

The shared alert rules and HUD notification engine handle attacks, shield transitions, hull, heat, fuel, fighter loss, interdiction outcomes, rewards and combat mission expiry. Notification priority comes from evidence. The compact defensive readout uses current Status flags rather than predicting a threat. Hidden frames stay under Smart HUD Visibility while recorded observations continue updating. No journal data dispatches game input.

## Persistence and integration

The shared Rust journal reducer records combat history in the existing Commander Operations projection. On upgrade, retained journal history fills only the added Phase 4 projection for databases already on projection v2. Existing profiles, manual count audit and prior session data survive replays. There are no new schema tables, dependencies or external service calls. The main workbench and native overlay receive projections from the same authoritative state and use the existing cross-platform renderer and IPC. The desktop bridge exposes a typed read view and two scoped local edits, preferences and manual counts.

**Diagnostics → Combat journal replay** plays a deterministic fixture in memory. It never writes to the live journal or changes the live ledger. The support export retains the existing redaction rules. [HUD IPC](OVERLAY-IPC-PROTOCOL.md) · [Visibility](VISIBILITY-RULES.md) · [Licensing](LICENSING.md)

### Elite Intel and future VR

Future consumers can build on read-only target scan, defence, reward and mission projections with source, age, confidence and simulation state. There is no new advertised Elite Intel command. Any future contract requires agreement with the Elite Intel project. The renderers still consume platform-neutral frames and shared layouts. VR input, placement and rendering are deferred. [Current Elite Intel contract](../ELITE-INTEL.md)

## Gameplay acceptance

On Windows and Linux Proton, test a real scan from acquisition through unlock and retargeting. Check shield loss and restoration, fighter switching and hull reports, a bounty and a bond redemption, a solo or wing mission, and deadline reminders. Verify menu suppression, restart, game close, click-through and layout persistence. On Linux, test an X11 session and the experimental XWayland path independently. Confirm focus and stacking on the actual compositor. [Cross-platform testing guide](TESTING-GUIDE.md)
