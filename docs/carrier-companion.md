# Fleet Carrier companion — v0.11.0

Promoted from combined Preview 6 with the user's release approval. The feature is
available in stable v0.11.0 and remains in the shared Preview channel.

The approved Option 01 layout replaces Fleet Carrier's raw record viewer with a
cinematic owned-carrier banner, scheduled-jump card, tritium/free-capacity/docking
summary and six essential service tiles. Services shows the fuller list; Jump
history retains the latest 50 request/cancellation/completion observations.
The sidebar and other workspaces are unchanged.

## Use

For stable, use **Settings → Check for updates** or close FrameShift and run the
[official v0.11.0 installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.11.0).
Production retains its existing identity and data. Preview data is not copied.

For isolated testing, close Preview and install
`FrameShift Command Preview_0.11.0-preview.6_x64-setup.exe` from
`.tools/preview/delivery/`. This updates the existing combined Preview,
`com.frameshift.command.preview`, retaining its database, settings, Explorer,
Exobiology, Powerplay, notification and voice features. It does not install or
update the production app. The installer was built but not executed automatically.

Select the Commander and open **Fleet Carrier**. Open carrier management in Elite
to refresh owned-carrier details. Ownership comes from personal CarrierStats or
CarrierBuy records, never docking at another carrier or matching a station name.
Squadron carrier records are excluded from this personal-carrier view.

Enable **Show jump overlay**. Drag its header to move it; the lock prevents dragging.
Settings provides 380/420/440 px width, 85/100/115% text, background opacity,
optional service icons and click-through. **Unlock and recenter overlay** in the
main tab restores interaction even if the overlay is locked or inaccessible.
Top right / Bottom right place it on its current monitor. Positions are saved in
physical screen coordinates and checked against monitor work areas on restoration.
The overlay remains always on top independently of game focus. It may be obscured
by exclusive fullscreen games; windowed/borderless mode is the practical target.

## Data and timing

- The timer uses CarrierJumpRequest.DepartureTime and the current UTC clock.
  No fixed fifteen-minute assumption and no decrementing persisted counter.
- Closing Elite or disconnecting the watcher does not stop the saved countdown
  while FrameShift runs. Closing FrameShift removes the overlay; restarting
  recomputes the deadline. A delayed tick or resume from sleep also recomputes it.
- Zero means **Awaiting confirmation**, never a completed jump. Only a matching
  recorded carrier-arrival event confirms it. New cancellations, replacement
  requests and service changes require fresh game data. Offline/unobserved changes
  cannot be inferred. A scheduled departure is not guaranteed actual departure.
- CarrierJump matches CarrierID or the FleetCarrier MarketID. A completion for a
  different carrier does not affect the owner; an unmatched destination cannot
  complete the current schedule. Older requests cannot revive a cancelled or
  completed schedule. Equal-second cancellation wins over its request.
- Location/Docked observations can precede management on login: recorded sightings
  are joined only after the same carrier ID is identified as owned. No assumption
  that the Commander's current system is the carrier's system when managing remotely.
- Service Activated/Enabled flags and subsequent activate/deactivate/pause/resume
  observations distinguish Active, Suspended, Not installed and Unknown. Missing
  fields never imply availability. Status is last recorded, not remotely live.
- Missing names, locations, fuel, capacity, destinations and dates remain unknown.
  Artwork is a bundled original AI illustration, not a screenshot or the owner's
  exact cosmetic configuration; see the asset's attribution notice.

Schema reference: [Frontier Player Journal manual, Fleet Carriers](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf).
No account, API credential, remote provider, game control or journal write is added.
The one-time database upgrade rebuilds only carrier state from retained journal
events, preserving existing inventory, credits, offsets and preferences. Carrier
state is Commander-specific and replay reads its separate database.

## Verification and limits

Stable acceptance, including game-closed visibility/countdown and an isolated
v0.10.10-to-v0.11.0 data upgrade, is recorded in
[the release report](RELEASE-0.11.0.md). The following records describe Preview 6.

See [build/test receipt](carrier-verification.json) and
[packaged Windows checks](carrier-native-verification.json). All screenshots use
synthetic journals and no personal journal data. The Windows checks confirm the
actual native overlay is visible/topmost, responds to saved settings, places itself
on the monitor, restores position and schedule after restart, and continues its
countdown with the journal watcher disconnected. They exercise live rescheduling,
cancellation, deadline expiry, matching completion, Commander/replay isolation and
read-only import. Pointer dragging and actual mouse passthrough remain manual
acceptance; settings/guarded dragging and native ignore-cursor calls were checked.

Elite was detected running and was left untouched. Game-closed display and real
game fullscreen behaviour were not manually verified; visibility has no game
process/focus gate. Sleep recovery is covered by clock-jump unit tests, not a
physical suspend of the user's PC.

The WebDriver changes WebView viewport dimensions, not the outer native host:
the receipt records both separately. Tested browser sizes include 1920x1080,
1080x960, 760x1000 and 560x600; native WebView checks include 1080x960, 1920x1080
and 560x600 within the existing 1200x960 outer host. Do not represent these as
physical outer-window resizing acceptance.

Actual screenshots: [tab](screenshots/carrier/native-1080x960.png),
[compact overlay](screenshots/carrier/native-overlay-420.png),
[minimum viewport](screenshots/carrier/overview-560x600.png).

## Rollback

Before downgrading stable, export a private database backup, retain WebView
preferences and close the app before installing v0.10.10. Preview can be
uninstalled independently; retain its data if returning to the test build. Do not
replace production data with a Preview database or downgrade either database
without a backup. The user separately approved v0.11.0 stable publication.

## Changed files

- `src-tauri/src/carrier.rs`: owned-carrier projection and lifecycle tests.
- `src-tauri/src/carrier_overlay.rs`: native companion window, settings and placement.
- `src-tauri/src/state.rs`, `db.rs`, `desktop.rs`, `lib.rs`: ingestion, isolated
  projection upgrade, publication and command registration.
- `src/components/FleetCarrier.tsx`, `fleet-carrier.css`: overview, services/history,
  controls and shared countdown/overlay presentation.
- `src/lib/carrier.ts`, `carrier-client.ts`, `types.ts`: typed state, deadline and
  service interpretation, subscription/preferences.
- `src/App.tsx`, `main.tsx`, `components/MarketUtilities.tsx`: navigation and overlay
  entry point; removal of the superseded raw carrier view.
- Carrier capability/preview config/generated schema, original bundled artwork,
  unit/browser fixtures, `scripts/carrier-smoke.mjs`, README and this documentation.

Implementation commit: `58432492f7c557ed406c0682f7495e1362a91fe6` on local `preview`.
