# Navigation implementation audit — 2 November 2026

Baseline: private `preview` at `8344c52` (stable v0.11.1). Work stays on the shared
Preview branch, with the existing isolated Preview identity and read-only journals.

## Architecture before editing

- Rust `GalaxyState`/Commander projections, SQLite transactions and snapshot deltas
  already provide Commander, Live/Legacy, replay and restart isolation.
- `journal.rs` watches journals, Status and NavRoute companion files, including
  rotations, partial writes and duplicate protection. No second watcher is needed.
- `carrier.rs` distinguishes owned carriers, scheduled/cancelled jumps and observed
  arrivals; `CarrierDepositFuel.Total` updates the recorded tank, not cargo stock.
- Explorer already preserves the in-game NavRoute. Its routes and mission/market
  itineraries remain independent; Navigation will offer explicit import/handoffs.
- Existing Tauri pop-out windows, renderer recovery, monitor bounds, notifications
  and the single Windows/Kokoro voice scheduler can be extended.

## External contract gate

The live [Spansh OpenAPI documentation](https://docs.spansh.co.uk/) was retrieved and
parsed from its embedded `window.apiDocs` object. The current contract is **3.3.0**,
OpenAPI 3.1.0. It documents only GET `/dump/{id64}`, `/system/{id64}`,
`/body/{id64}` and `/station/{marketId}`. It contains **no routing submission,
route-job status, carrier-fuel calculation or cancellation contract**. No route API
requests will be guessed from private website calls. No routing-specific API terms
or licence are declared in that OpenAPI document.

Therefore both planners must provide working offline plans, validated route
import/export and explicit handoff to the official [Fleet Carrier](https://spansh.co.uk/fleet-carrier),
[Neutron](https://spansh.co.uk/plotter) and [Galaxy](https://spansh.co.uk/exact-plotter)
planners. Online automatic routing and job polling remain unavailable until the
provider publishes a supported contract and applicable usage conditions. A documented
system lookup may enrich user-selected numeric system IDs after explicit consent;
only those IDs are sent, never journal files or Commander information.

Fuel budgets use supplied per-leg estimates or explicit manual figures with source
and time. No unverified Tritium/load formula is introduced. Missing estimates,
coordinates, reserve margin or full jump counts remain unknown. Sparse neutron
waypoints are not represented as a complete list of individual jumps.

## Journal truth rules

[Journal travel](https://doc.elitedangereuse.fr/Travel/),
[carrier events](https://doc.elitedangereuse.fr/Fleet%20Carriers/) and
[other events](https://doc.elitedangereuse.fr/Other%20Events/) were inspected.

- CarrierJumpRequest schedules travel; DepartureTime is UTC. Expiry means pending
  verification. CarrierJump or a matching owned-carrier location observation may
  confirm arrival; merely moving the Commander's ship cannot move a carrier route.
- FSDTarget selects a target; it never confirms arrival. Matching FSDJump advances
  ship routes. Sparse-waypoint intermediate jumps are not automatically deviations.
- JetConeBoost supplies the actual BoostValue. A neutron star's presence alone
  confirms nothing. JetConeDamage identifies a module but supplies no health value.
- Loadout may supply module health. Repair/AFMU observations update only what their
  supported fields establish; an unquantified repair is not assumed to restore 100%.
- Status fuel readings require matching Commander/ship/session and freshness.
- Manual completions remain distinct from journal confirmations; later evidence
  reconciles them without duplicating progress or speaking imported history.

## Validation scope

Deterministic fixtures will cover import/schema/range/fuel validation, progress and
event ordering, carrier schedules/cancellations, sparse routes, profile/replay
isolation, persistence, overlay controls and required viewport sizes. Native tests
use only isolated synthetic journals. Genuine provider routing and real-game
borderless/exclusive-fullscreen/DPI/audio checks cannot be certified by mocks.
