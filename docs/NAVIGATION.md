# Original Navigation implementation — Preview 0.12.0-preview.4

The current workspace was simplified in **0.12.1-preview.5**. Use [Simple Route Tracker](NAVIGATION-SIMPLE.md) for the current UI and installation instructions. The sections below record the original implementation and its retained underlying data/overlay behaviour; the old planner tabs and manual forms are no longer shown.

Implemented on the shared private `preview` branch, based on stable v0.11.1.
Master, production identity, public downloads and updater feed are unchanged.
Explorer, Exobiology, Powerplay and existing route tools remain in this same Preview.

## Install and use

Close Preview and run
`.tools/preview/delivery/FrameShift Command Preview_0.12.0-preview.4_x64-setup.exe`.
The unsigned x64 installer is approximately 50.6 MiB. The executable is
`.tools/preview/FrameShift-Command-Preview.exe`. The installer was built; its
installation wizard has not been executed as part of automated acceptance.
Original Navigation acceptance is in the [Preview 1 build record](navigation-build.json). The current file-import addition has a separate [usage guide and receipt](NAVIGATION-IMPORT.md).

Launch **FrameShift Command Preview**, connect journals using the existing Settings
page and select a Commander. Choose **Operations → Navigation**.

1. Open Fleet Carrier planner or Neutron / Galaxy planner. Carrier origin is the
   separately observed owned-carrier location, with a manual override. Ship origin
   uses the selected Commander's location. These are never equated.
2. Use **Open official Spansh planner** for actual provider routing. Download its completed Neutron or Fleet Carrier route as JSON (recommended) or English CSV, then choose **Import Spansh JSON / CSV** to review and save it directly. In-app manual planning also accepts an origin, destination and ordered intermediate systems; it does not calculate a shortest path or insert missing jump systems.
3. Review the plan. Known journal coordinates supply Euclidean distances; other
   leg distances can be entered explicitly. Carrier fuel estimates are optional,
   require a dated source/basis, and are not calculated with an invented formula.
4. Save, open Saved routes, review the full itinerary and activate/resume guidance.
   Review range, fuel/load, permits, boosted arrival and an unboosted exit route.
   Unknown distances remain unverified; activation is not a feasibility guarantee.
5. Copy next waypoint. Navigate in the game yourself. FrameShift never operates
   the Galaxy Map, issues key sequences or schedules carrier jumps.

Active route shows origin/destination, source, next system, confirmed/manual
completions, remaining stops/jumps, distance and configurable time estimates.
Pause, cancel, previous, set-next and manual-confirm controls are provided.
Saved routes support rename, duplicate, export, import and deletion when inactive.
Reversal is restricted to carrier/full jump lists: it clears fuel estimates and
direction-dependent stop annotations and requires a fresh safety review. Sparse
neutron waypoint lists must be replotted externally instead of blindly reversed.

Carrier plans list every planned jump. Neutron plans can contain sparse waypoints;
intermediate ship jumps are counted as observations without marking a deviation
just because they are absent from that sparse list. Known full jump lists detect
off-route arrivals. Use Replan or manual correction to recover.

## Provider contract and privacy

The [Spansh OpenAPI documentation](https://docs.spansh.co.uk/) was checked on
2 November 2026: contract 3.3.0, OAS 3.1.0. Its published paths are GET dump,
system, body and station lookups. There is no route-submission, route-job polling
or carrier fuel-calculation contract. Therefore **automatic online route
calculation, asynchronous route jobs and automatic injection/boost routing are
unavailable in this build**. No private website endpoints or HTML route scraping
were substituted. No routing-specific API terms were declared in that contract.

The supported fallback is official planner handoff, direct local **Spansh Neutron/Fleet Carrier JSON and English CSV import**, an ordered-plan editor and FrameShift JSON import/export. Review before saving and activation. Unexpected layouts and Galaxy Plotter exports with ship fuel/injection requirements are not treated as carrier routes. [Supported formats, field meanings and checks](NAVIGATION-IMPORT.md). In-game NavRoute can also be explicitly imported; Explorer's own route remains intact.

Optional coordinate lookup uses documented GET `/api/system/{id64}`. A real Sol
lookup at address `10477373803` returned HTTP 200 with verified name, address and
coordinates during implementation. Navigation requires its own network opt-in
**and** existing Spansh provider consent. Replay disables this lookup. Only the
entered numeric system address goes to Spansh, never Commander information,
journals, inventory or a route upload.

Lookup has a 5-second connect/15-second request timeout, bounded HTTP retry/backoff,
an 8 MB response cap, schema/identity checks, at most four concurrent requests,
explicit cancellation and a 24-hour cache limited to 200 normalized systems.
Closing the editor cancels its request; abandoned replies cannot replace a new
editor/profile. Consent and replay mode are rechecked after a response.

**Next step for automatic routing:** obtain a provider-supported, published route
submission/result/job/cancellation schema and applicable usage conditions. Add
its adapter and recorded fixtures behind the existing consent/cancellation layer.
Genuine live routing is blocked on that contract, not certified by the mocks.

## Data and fuel truth

- Tank Tritium and separate carrier cargo Tritium are different inputs. The latest
  dated manual tank override can supersede the last CarrierStats/DepositFuel
  observation. Cargo Tritium and carrier load are explicitly entered where missing.
  Current ship cargo is never treated as carrier fuel stock.
- Fuel use comes only from supplied per-leg estimates with source/date. Reserve
  margin is tank + recorded cargo − remaining estimate − configured reserve. Missing
  stock or fuel estimates yield **Unknown**, not zero. Tank transfer needs and
  additional stock deficits are distinct; no tank capacity is assumed.
- Fuel/load observations older than 24 hours, missing dates and unknown leg
  distances remain visibly qualified. Imported estimates are not automatically
  recomputed after load changes; replot externally and update the plan.
- Ship maximum jump range and tank/cargo capacities are recorded loadout values.
  Current fuel/cargo is shown only through existing fresh, scoped own-ship Status
  telemetry. Manual ship range/reserve inputs are available. Low reserve can warn
  in the route summary; no unsupported remaining-range formula is applied.
- Default timing assumptions are 15 min preparation + 1 min transit per carrier
  jump, 5 min between jumps, and 60 seconds per known ship jump. These are editable
  planning assumptions, not measured cooldowns. Sparse unknown jump counts/time
  remain unknown.

## Journal semantics and persistence

The existing watcher, journal discovery, partial-write handling, SQLite
transactions and snapshot transport are reused. Plans/settings/progress live in
the existing Commander projection with additive defaults. A one-time upgrade
seeds dated current loadout/carrier observations without replacing other data.
Late historical files preserve route controls and progress. Logs and plans are
bounded: 100 history rows, 30 recent notices, 20 routes, 2,000 waypoints per route
and 10,000 waypoints across saved routes. Import limit is 2 MB.

Supported observations:

| Events | Interpretation |
| --- | --- |
| LoadGame, Loadout, ShipyardSwap/New | Bind guidance to ship identity, clear unsupported boost/health assumptions on ship/session changes; use supplied module health only. |
| Location, FSDJump, FSDTarget | Target selection does not advance; matching own-ship FSDJump confirms a ship stop. Taxi/multicrew jumps do not advance it. |
| JetConeBoost, JetConeDamage | Use actual BoostValue; damage without health becomes unknown health with a warning. |
| AfmuRepairs, Repair/RepairAll/RebootRepair | AFMU Health is accepted when present; unquantified repairs do not imply 100%. |
| NavRoute/NavRouteClear, FuelScoop, existing Status | Observe route changes/clearing; reuse scoped fuel/status. Importing game routes remains explicit. |
| CarrierStats, CarrierDepositFuel | Owned carrier identity and recorded tank; Total is tank fuel rather than cargo. |
| CarrierJumpRequest, CarrierJumpCancelled | Scheduled and cancelled states; never completed travel. |
| CarrierJump, owned-carrier Location/Docked | Matching owned carrier address/identity/location can confirm arrival. Ship movement alone cannot. |

Departure countdown uses actual UTC DepartureTime. After expiry it says **Pending
verification**. If offline/not aboard prevents an arrival event, use manual
confirmation; later matching observations upgrade that entry to confirmed without
advancing twice. Duplicate and out-of-order observations are guarded. Missing
events never become clock-based arrival claims.

## HUD, notifications and speech

Navigation → Active route or Settings → Navigation HUD:

- Optional independent topmost transparent desktop window, with Minimal, Ship and
  Carrier modes. It updates from the selected Commander/route, with no second watcher.
- Drag the header when unlocked; resize its edges. Saved bounds are recovered to
  a visible monitor work area. Width/height, scale, font size and background opacity
  are configurable. Lock fixes position/size; click-through also locks it.
- Recover / unlock HUD in the main app restores interactivity and centers it.
  Hide does not cancel guidance. Manual next is explicitly a manual confirmation.
- Optional global shortcuts start disabled. Ctrl+Alt plus one letter/digit can be
  configured separately for hide/show and copy-next. Defaults N and C. Windows
  registration conflicts are reported; no input hook or game injection is used.
- Works as a desktop companion when the game is closed, including countdowns.
  A passed deadline still cannot confirm an unobserved carrier arrival.
- Use borderless-windowed gameplay. Exclusive fullscreen/driver overlays can hide
  desktop windows. Exclusive rendering mode is not reliably distinguished by the
  existing window detector; real-game visibility remains a manual acceptance item.

Each navigation event has independent app popup, game notification overlay and
voice switches, initially off. Global notification location, game-overlay consent
and category settings still apply. Game-only navigation notices do not leak onto
the app popup surface. Existing duration, history, dedup and overlay services are
reused. Baselines, replay, old records and profile switches are silent; fresh
events have a ten-second per-kind cooldown. Departure approach is a once-per-
schedule reminder in the last minute, not arrival confirmation.

For speech also enable Settings → Voice Announcements → Other, plus Navigation
guidance (opt-in), and enable desired events in Navigation Settings. Controlled
templates use the existing Windows/Kokoro scheduler and generic profile; arbitrary
notification titles are not spoken. Historical queues are not replayed.

## Portable JSON format

Top level: `{"format":"frameshift-navigation","version":1,"route":{...}}`.
Route requires name, kind (`carrier`, `neutron`, `galaxy`), source, granularity
(`jumps` or sparse `waypoints`) and ordered waypoints including origin. Carrier
granularity must be `jumps`. Optional range is LY. Each waypoint has a system
name; optional numeric address is a **string** to preserve ID64 precision; coords
are `[x,y,z]` in LY. Distance is the incoming leg in LY; fuel is an optional
incoming carrier leg estimate in tonnes. Neutron/refuel flags describe stops;
optional jumps is a supplied count for a sparse leg.

Fuel entries require a named `fuel_basis` and RFC3339 `source_at`. Export includes
progress for reference; import generates a new ID, discards active bindings and
completion claims, and requires a fresh safety review. It never silently activates
an imported route. Export through the app provides the exact complete schema.

## Validation and remaining manual acceptance

Automated: 700 frontend tests, 155 Rust tests (two existing benchmarks ignored),
235 distinct browser cases across the full run and focused rechecks. Native
packaged Preview acceptance uses synthetic journals and isolated SQLite/WebView
data: [machine-readable report](navigation-native-acceptance.json). It covers
target versus arrival, actual boost and damage/repair, duplicate jumps, ship/
Commander/replay isolation, carrier schedule/cancel/arrival/manual reconciliation,
HUD settings/recovery, read-only observation and restart persistence. API mocks
cover schema, HTTP errors/retry, timeout, response bounds and cancellation.

Eight browser viewport sizes were checked: 1920×1080, 1600×900, 1366×768,
1080×1920, **1080×960**, 900×900, 760×1000 and 560×600. All six sections were
checked for horizontal overflow and controls crossing window edges. Native
startup was verified at an actual outer 1080×960, with a 1064×921 content viewport
after chrome; its additional matrix resizes the embedded WebDriver view, not the
physical host window. Text readability and scrolling were visually inspected.

Before approving production, manually verify:

- [ ] Install/upgrade Preview alongside stable, verify the expected data paths and
  updater-disabled badge; take a Preview SQLite backup first.
- [ ] Plot a real route externally, download JSON or English CSV, import and review it. Compare every
  carrier distance/fuel/load/permit requirement and ship boost/escape/refuel stop.
- [ ] Test real carrier request/cancel/arrival, closing/reopening the game before
  departure and manual reconciliation when no arrival journal is available.
- [ ] Test genuine FSDJump/target/boost/AFMU events and actual ship switching.
- [ ] Verify HUD visibility, dragging, resizing, click-through recovery, hotkey
  registration/conflicts and user-initiated clipboard copying over borderless Elite.
- [ ] Check physical portrait/landscape monitors, mixed DPI and monitor removal.
- [ ] Check selected Windows/Kokoro voice and actual audio output/device.
- [ ] Confirm no old notices speak on reconnect, restart or replay.

Live gameplay, genuine automated Spansh routing, exclusive-fullscreen rendering,
physical monitor/DPI combinations, audible output and installer execution are
**not** claimed as passed.

Rollback: close Preview and return to stable FrameShift Command v0.11.1. Its
production database is separate. To downgrade Preview itself, export plans and
back up its database/WebView preferences first; earlier versions ignore the new
Navigation projection and should not be expected to preserve it after writes.
No Preview-to-production data migration or public release was performed.

## Screenshots

All screenshot data is explicitly synthetic.

![Primary native Preview content](screenshots/navigation/native-actual-1080x960.png)

[1920×1080](screenshots/navigation/navigation-1920x1080.png),
[1600×900](screenshots/navigation/navigation-1600x900.png),
[1366×768](screenshots/navigation/navigation-1366x768.png),
[1080×1920](screenshots/navigation/navigation-1080x1920.png),
[1080×960](screenshots/navigation/navigation-1080x960.png),
[900×900](screenshots/navigation/navigation-900x900.png),
[760×1000](screenshots/navigation/navigation-760x1000.png),
[560×600](screenshots/navigation/navigation-560x600.png),
[Carrier HUD](screenshots/navigation/hud-carrier.png).

## Source changes

| Area | Files |
| --- | --- |
| State, validation, progress and persistence | `src-tauri/src/navigation.rs`, `navigation_tests.rs`, `state.rs`, `db.rs` |
| Documented provider adapter and commands | `src-tauri/src/navigation_desktop.rs`, `desktop.rs`, `lib.rs` |
| Shared companion window and Navigation HUD | `src-tauri/src/companion_window.rs`, `navigation_overlay.rs`, `navigation_hotkeys.rs`, `carrier_overlay.rs`, Cargo feature/capability configuration |
| Page, settings and route tools | `src/components/NavigationWorkspace.tsx`, `NavigationOverlay.tsx`, `src/lib/navigation-plan.ts`, `navigation-overlay.ts`, `src/navigation-workspace.css`, App/types/main integration |
| Existing notification and generic voice extensions | `NavigationRuntime.tsx`, `notification-core.ts`, `Notifications.tsx`, `VoiceSettings.tsx`, native `voice_core.rs` and `voice_tests.rs` |
| Verification and delivery | Navigation unit tests, `tests/navigation-fixture.mjs`, `tests/ui/navigation-workspace.spec.ts`, sidebar expectation, `scripts/navigation-workspace-smoke.mjs`, screenshots and native/build reports |

Reviewable implementation commits: `793f90f` (state/native), `28be477` (UI and
announcements), `63d5d2d` (compact HUD), `e688b2f` (vehicle mismatch feedback),
and `3b8ba2e` (reviewed-copy rebinding). Delivery configuration/documentation is a
separate commit. These commits are local to `preview`; no remote push or public
release was part of this implementation request.
