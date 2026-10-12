# Nearby Signal Sources — 0.1.16

The flow is Nav Beacon/FSS journal events → native Rust projection and SQLite → snapshot updates → Current System's scrollable list. All FSSSignalDiscovered observations are retained, with original localized names, USS/object types, threat and other extensible fields. NavBeaconScan adds an observation marker; it is not treated as a complete inventory of signals.

Only current-system/current-visit observations appear. Timed signals use event timestamp + TimeRemaining, including fractional seconds, rather than import time. Expired entries are omitted. Missing expiry remains unknown. New sessions and actual jumps clear prior-visit observations so returning to a system does not resurrect old unexpired object records. Named stations/carriers are refreshed; USS records have no stable ID and repeated observations can be separate entries.

A one-time signal projection migration reads retained raw journal events in the same source/position order as existing historical replay. It replaces only signals and beacon metadata; raw events, checkpoints, inventory, credits and preferences remain intact. HGE Finder and assistant HGE tools retain the HGE-only filter. The browser replay mirrors these events.

The panel uses a fixed 112px list at desktop widths and 190px on portrait widths, native vertical scrolling, thin scrollbar and keyboard focus. Each row includes the name, type, available threat and countdown; hovering adds the original observation and spawning faction. The displayed number counts observations, not a guaranteed unique signal census.

Field meanings are documented in Frontier's [Journal Manual §6.6](https://hosting.zaonce.net/community/journal/v26/Journal-Manual-v26.pdf). Actual gameplay signal coverage after a beacon scan is limited by the records the game writes.

Verification: 49 frontend tests, 27 Rust tests including original expiry/all-type/visit reset and migration preserving unrelated state; native verification is recorded in signals-verification.json after the packaged-app smoke run.

The 0.1.15 correction preserves discovery records that the real game reports immediately before Location at login. Unresolved addresses are buffered until the matching location arrives, and other-system observations stay hidden. Location preserves same-session matching observations; FSDJump/CarrierJump still clear the previous visit. Projection migration version 2 runs once for existing 0.1.14 databases to restore erased records. The failure was reproduced from a real gameplay journal in HIP 359: five discovery records before Location, then NavBeaconScan reporting 40 bodies. That session did not log additional USS emission discoveries.

### Supercruise phase

SupercruiseEntry after the current visit's NavBeaconScan automatically selects USS; All remains available. The panel prioritizes HGEs, then newer discovery records, while merging subsequent FSSSignalDiscovered observations. SupercruiseEntry/Exit do not replace the full system record or clear the beacon/current signals. Exit returns to the default All view. A manual USS/All selection lasts until the flight/scan/visit context changes. The phase itself contains no emission inventory: when no USS discovery records exist, the panel explicitly waits and explains FSS identification. Local gameplay journal inspection confirmed this limitation in the observed session. Backend migration version 3 restores the flight context from existing journal history while preserving inventory/checkpoints.
