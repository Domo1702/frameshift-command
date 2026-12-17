# Telemetry source audit and capability matrix

Phase 1 uses Frontier’s documented read-only interfaces. The compiled registry in src-tauri/src/hud_telemetry.rs is served by the Tactical HUD Diagnostics panel. The registry describes type, units, context, source and freshness for each HUD reading. The app distinguishes DIRECT readings, SNAPSHOT samples, DERIVED values, ESTIMATED values without a Phase 1 provider, UNAVAILABLE values and SIMULATED demo data.

| Area | Audited sources and supported use | Quality and invalidation |
| --- | --- | --- |
| Session identity | FileHeader and the historical Fileheader spelling, Commander, LoadGame, Loadout, Died, Resurrect and Shutdown / ShutDown | Direct identity, game version and ship. A lifecycle boundary clears session readings and active notices. |
| Own ship name | LoadGame and Loadout `ShipName`, SetUserShipName `UserShipName`, ShipyardSwap and ShipyardNew | The live Ship Readout prefers the reported custom name and falls back to the hull model. Renames apply to the current ship ID. Ship switches and session changes clear the previous name. |
| System, body and station | Location, FSDJump, CarrierJump, StartJump, SupercruiseEntry/Exit, Docked, Undocked, ApproachBody, LeaveBody, ApproachSettlement, Touchdown and Liftoff | Reported names and derived navigation transitions, invalidated on system, body or session change. |
| Mode and safety | Status.json GuiFocus, Flags and Flags2 | Docked, landed, supercruise, charging, vehicle mode, hardpoints, shields, FSD cooldown, low fuel and heat. Context-dependent bits are only used in the relevant context. |
| Measurements | Status.json Fuel.FuelMain, Cargo, Pips, Latitude, Longitude, Heading, Altitude, Health and Oxygen | Finite and range-checked. Fuel and cargo are tonnes, coordinates and heading are degrees, altitude is metres, half-pips are divided by two and on-foot fractions are converted to percent. |
| Route | NavRoute / NavRouteClear and NavRoute.json Route array | Last verified route waypoint. Requires current-session attribution. |
| Mining | ProspectedAsteroid, AsteroidCracked and MiningRefined | Reported composition, remaining percentage and motherlode. User platinum threshold is derived from a reported platinum share. No market estimates. |
| Surface survey | ScanOrganic, Scan, FSSBodySignals and SAASignalsFound | Reported stage and species, counts only from reported signal entries. Scope ends with body/session change. |
| Combat | ShipTargeted, ShieldState, HullDamage, UnderAttack, Bounty, Interdicted, Interdiction, HeatWarning and HeatDamage | Target hull/shields are snapshots at scan time. Own hull uses a player-piloted, non-fighter damage event with a valid Health fraction. Rewards are latest reported awards. |
| Inventory | MaterialCollected, MaterialDiscovered, Cargo, CollectCargo, EjectCargo, MiningRefined, Materials and Cargo.json | Inventory events support notices. The HUD reports cargo mass from Status.json. The existing importer retains supplementary inventory information. |
| Missions | MissionAccepted, MissionCompleted, MissionFailed, MissionAbandoned and MissionRedirected | Documented distinct events with a mission identifier. Unknown progress and expiry variants are ignored unless verified. |
| Signals | FSSSignalDiscovered and verified biological signal arrays | HGE uses the reported VeryValuableSalvage token. Distance is unavailable; optional source time-to-live enables expiry. |
| Wing and communications | WingInvite, WingAdd, WingJoin, WingLeave and ReceiveText | WingAdd is member joined. ReceiveText is restricted to eligible player channels. The HUD stores no message body. |
| Additional sources | ModulesInfo.json, Market.json, Backpack.json, ShipLocker.json, RefuelAll, RefuelPartial, FuelScoop, JetConeBoost, Embark and Disembark | Existing importer owns companion data. These are recognized inputs or context boundaries. Phase 1 adds no continuous readings or completion inference from isolated fuel events. |

On-foot context, health and oxygen may be absent on older game versions. Ship shield percentage, continuous enemy measurements, live threat prediction, precise signal distance and market-independent mining valuations are unavailable. A specimen log records a stage and does not imply a numeric sample count. A mission expiry, mission kill/progress marker, wing member departure identifier or fuel scoop completion requires a documented supported event or a verified transition. Own ship hull remains a sampled value. Status snapshot age is not a watchdog: session binding and native window matching determine eligibility.

Every journal receipt has a schema version, an ID derived from source path/offset and digest, event type, source, game and receipt time, session ID, current context, replay/simulation indicators and a normalized payload where applicable. Journal ordering and timestamps protect against unrelated late rows. Equal-time distinct records retain their identities. The persistent SQLite checkpoint is authoritative for restart and repeated-read deduplication.

## References

- [Frontier Player Journal manual v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf)
- [Frontier Player Journal manual v32](https://hosting.zaonce.net/community/journal/v32/Journal_Manual-v32.pdf)
- [Maintained journal documentation and expanded Status flags](https://elite-journal.readthedocs.io/en/latest/Status%20File.html)
- [Maintained journal event chapters](https://elite-journal.readthedocs.io/en/latest/)
- [Frontier EULA](https://www.frontier.co.uk/legal/eula)
- [Frontier support on client manipulation and automation](https://customersupport.frontier.co.uk/hc/en-us/articles/25580652532764-Moderation-Support-Guide)
