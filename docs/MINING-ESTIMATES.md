# Live Mining estimates and collectors — Preview 0.12.0-preview.2

This combined Preview retains Navigation, Explorer, Exobiology, Powerplay and all
existing features. Source is on `preview`. Master and public updates are unchanged.

## What was fixed

MiningRefined and Market.json can use `$tritium_name;` while Cargo.json uses
`tritium`. Valuation now normalizes both through the existing commodity identity
helper. Limpets are excluded from sale-value totals, so their missing market quote
does not invalidate the mined cargo. The previous 24-hour rejection made otherwise
usable older observations disappear.

Estimates now distinguish:

- Dated recorded sell prices, with **Historical** labels beyond 24 hours.
- A recorded galactic average when the recorded sell price is zero/missing, labelled
  **galactic average**, without claiming an available buyer.
- Explicit fetched or manual per-commodity price estimates.
- Partial totals when only some commodities have prices, listing missing materials.
  If none have prices, value remains unavailable. No fabricated price defaults.

Reference prices expire after 30 days. Cargo, refined value and refined value/hour
are estimates, not credits earned or guaranteed proceeds. Hourly rate waits for
one minute of session data. Missing price coverage remains visible.

## Using it

Close Preview and install
`.tools/preview/delivery/FrameShift Command Preview_0.12.0-preview.2_x64-setup.exe`.
Launch **FrameShift Command Preview → Mining → Live Mining**.

Enable **Cockpit settings → Show value estimates**. When no prices are available,
expand **Price estimates · sources and manual prices** below the cockpit cards:

1. **Fetch nearby sell prices** uses the existing market providers and their consent
   settings, within 100 LY, for up to 20 cargo/refined commodities. Only dated buyer
   quotes with positive price and demand qualify. It runs only on an explicit click.
2. Alternatively enter **Cr/t** and choose **Save manual prices**. Blank removes a
   saved override. Prices are scoped to the Commander and live/replay database.

Provider requests are sequential and paced; the lookup can be stopped and abandoned
responses cannot save into a different profile/system editor. An in-flight request
may finish in the existing public market cache. Existing network consent and replay
guards remain in place. Prices do not assume that every ship can land at the quoted
station or that the full cargo will receive the advertised price.

## Estimated collectors

The old display always said Unavailable. The shared journal projection now tracks
bounded, idempotent `LaunchDrone` records whose Type is Collection. Ship/system/
login/departure boundaries clear the relevant launch window. Cargo inventory is
not used as a deployed count. Ordinary collector capacity/lifetime comes from the
bundled Coriolis reference; the Mk II mining controller has a separately attributed
community reference. Enabled controllers are considered, with the shortest known
lifetime when launches cannot be attributed to an individual controller.

The cockpit displays **Estimated active collectors**, e.g. `~1 / 14`, and an expiry
countdown. This cannot detect early destruction, obstruction or targeted single-use
collection. Multi-controller capacity is shared with other limpet types. Unknown
controller lifetime does not become an invented timer. Optional total-capacity and
lifetime overrides are in Cockpit settings. Disconnect/replay does not claim a live
active count. Session reset does not pretend to destroy deployed limpets.

The existing projection upgrade rebuilds only operations observations while keeping
manual controls/preferences, other features and offsets. Journals remain read-only.

Sources: [Frontier journal LaunchDrone](https://doc.elitedangereuse.fr/Other%20Events/#launchdrone),
[Coriolis collector data](https://github.com/EDCD/coriolis-data/blob/master/modules/internal/collector_limpet_controllers.json),
[Mk II community reference](https://github.com/Neurosis404/EDMC-LimpetTimer).

## Verification

- TypeScript and combined Windows Preview build passed.
- 703 frontend tests and 157 Rust tests passed; two existing benchmarks remain ignored.
- All 24 focused Operations, Navigation and mining-price browser cases passed across
  the initial run and recheck. The first price-editor failure was an overly strict
  test locator, corrected to include the field's source text.
- Native synthetic journal acceptance confirmed the dollar-prefixed market price,
  refined total and Mk II collector estimate in the packaged app. It also reran
  existing operations lifecycle, Commander/replay and restart checks. The native
  helper now explicitly selects Live Mining after reopening the saved search view.
  [Native report](mining-fix-native.json).
- Primary native outer size 1080×960/content 1064×921; all eight browser/embedded
  sizes were checked. Physical monitor/DPI and genuine gameplay remain manual checks.

![Native synthetic mining values and collectors](screenshots/operations/native-estimates-collectors-preview2.png)

This installer is unsigned and was built, but its installation wizard was not
executed. Production data and updates were not modified. To roll back, close Preview
and use stable FrameShift Command; it has a separate production data directory.
