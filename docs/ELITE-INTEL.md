# Elite Intel page integration

Elite Intel can open FrameShift pages, including Tactical HUD settings, and use FrameShift's tools: the HGE search, ship builds, build engineering, finding an engineer, Powerplay targets, saved routes, Tactical HUD controls, the VR cockpit mirror, capturing the seat position it is placed from, and scrolling the open page. FrameShift also tells it where a market alert points, so the commander can say "take me there" ([Take me there](#take-me-there)). The local Tactical HUD action console is available independently. FrameShift's announcements are voiced by Elite Intel while it is connected, so the two apps never speak over each other ([Speech](#speech)); otherwise FrameShift speaks with its own Supertonic voice. **Speak through Elite Intel** is on by default. [Phase 6 implementation](tactical-hud/PHASE-6-IMPLEMENTATION.md)

Page navigation was introduced in v0.12.3. Named tabs are available in **v0.12.4** and **0.12.4-preview.1**.

FrameShift can optionally connect to Elite Intel's local WebSocket server and let its assistant open FrameShift pages. On Windows, use an Elite Intel build that supports the integration and accepts the packaged FrameShift WebView origin, http://tauri.localhost. The paired Elite Intel Integration Preview used for acceptance meets that requirement.

## Enable or disconnect

1. Open **Settings → Integrations → Elite Intel**.
2. Start a compatible Elite Intel build. Close any other Elite Intel instance so it can listen on port 7497.
3. Enable **Elite Intel connection**. The default is off.
4. Look for **Connected**, which means registration was acknowledged, not merely that a socket opened.

**Disconnect** pauses control until Connect is selected or FrameShift restarts. Switch the connection **off** to persistently disable it. Settings are saved for the application, independently of Commander and live/replay selection. Connection status and the last opened page are visible in Settings.

The default address is **`ws://127.0.0.1:7497`** on every computer. Loopback refers to that user's own computer. Elite Intel must run there on the matching port. **Advanced connection settings** accepts another local port/path and offers Apply address / Use default. Only `ws://` / `wss://` on `127.0.0.1` or `localhost` are accepted. Remote hosts, credentials, query strings and fragments are rejected. No new token/pairing protocol is assumed.

**Reconnect automatically while enabled** is on by default. Transport failures retry after 1, 2, 4, 8, 16 and at most 30 seconds. A rejected/missing registration acknowledgement stops retries and explains that Elite Intel needs its page-control extension; select Connect after updating it. A five-second opening timeout prevents a stalled connection from staying at Connecting indefinitely.

## Protocol version 1

Use UTF-8 JSON text frames. Other chatter on the socket is ignored and never displayed, persisted or executed by this client.

FrameShift opens the socket and sends registration on each connection. `pages` contains the complete current list, not just these examples:

```json
{
  "version": 1,
  "type": "integration.register",
  "client": "frameshift-command",
  "pages": [
    {
      "id": "materials",
      "label": "Materials",
      "tabs": [
        { "id": "raw", "label": "Raw" },
        { "id": "manufactured", "label": "Manufactured" }
      ]
    },
    { "id": "dashboard", "label": "Dashboard" }
  ]
}
```

`tabs` is optional and appears only on pages whose tabs Elite Intel can open. Elite Intel offers its assistant each page and each `page/tab` as one choice, so "show manufactured materials" becomes `materials` plus `manufactured`, never a tab paired with the wrong page.

Elite Intel stores that sending connection and its advertised pages, and replies within five seconds:

```json
{
  "version": 1,
  "type": "integration.registered",
  "client": "frameshift-command",
  "ok": true
}
```

Elite Intel exposes the assistant tool `frameshift_open_page`, with required string argument `page` and optional string argument `tab`. Their allowed values come from the registered page and tab IDs. Its handler creates a unique string request ID, sends only to the registered FrameShift connection and waits for the matching result:

```json
{
  "version": 1,
  "type": "tool_call",
  "id": "123",
  "target": "frameshift-command",
  "tool": "frameshift_open_page",
  "arguments": { "page": "materials", "tab": "manufactured" }
}
```

`tab` is present only when the user named one. Without it the page opens on whatever tab it shows.

FrameShift validates the request and opens the page through its existing navigation. With a tab, it asks the page to show that tab (`requestTab` in `src/lib/routed-tab.ts`). It replies only once that page's React view has committed, and with a tab, once the page reports that tab on screen (or the same page and tab are already displayed):

```json
{
  "version": 1,
  "type": "tool_result",
  "id": "123",
  "source": "frameshift-command",
  "ok": true,
  "data": { "page": "materials", "label": "Materials", "tab": "manufactured", "tabLabel": "Manufactured" }
}
```

`tab` and `tabLabel` appear only when a tab was requested.

Failure preserves the request ID and uses an error instead of data:

```json
{
  "version": 1,
  "type": "tool_result",
  "id": "123",
  "source": "frameshift-command",
  "ok": false,
  "error": {
    "code": "unsupported_page",
    "message": "The requested page is unavailable."
  }
}
```

Elite Intel must return the result to its assistant, remove the registration when the socket disconnects, return an offline error immediately when FrameShift is absent, and time out after **five seconds** without a matching result. It must not announce success merely because a message was sent, broadcast tool requests to chatter-monitor clients, or queue commands for reconnection. Existing chatter monitoring can continue alongside these structured messages.

## HGE search

Registration also declares the High Grade Emissions search, with every material the HGE Finder has a rule for:

```json
{
  "version": 1,
  "type": "integration.register",
  "client": "frameshift-command",
  "pages": [ ... ],
  "tools": [
    { "name": "frameshift_find_hge", "materials": ["Imperial Shielding", "Pharmaceutical Isolators", "..."] }
  ]
}
```

`tools` is optional, and Elite Intel offers its assistant the search only when it is there. The user says "use FrameShift to find pharmaceutical isolators within 200 light years", and Elite Intel calls:

```json
{
  "version": 1,
  "type": "tool_call",
  "id": "456",
  "target": "frameshift-command",
  "tool": "frameshift_find_hge",
  "arguments": { "material": "Pharmaceutical Isolators", "radius": 200 }
}
```

`material` is one of the declared materials, matched without regard to letter case. The declared materials stay English in every language, because they are the values Elite Intel's assistant picks from. `language` is optional: the game client's language ([Languages](#languages)), which `materialName` in the answer is in. `radius` is optional, in light years. The HGE Finder offers only 100, 250, 500, 1000 and 5000 LY, so FrameShift searches the smallest that covers `radius` (200 → 250), or 5000 when none does. Without `radius`, the page keeps its own setting.

FrameShift opens the HGE Finder and fills in the form as the user would: the material, its first suggested state, the radius, and the reference system cleared so it follows the journal. Then it runs the page's own search, so the page shows **Searching…** and then the results, exactly as if they were entered by hand. It answers with the rows the page shows, in the page's order and its current sort, at most 50:

```json
{
  "version": 1,
  "type": "tool_result",
  "id": "456",
  "source": "frameshift-command",
  "ok": true,
  "data": {
    "material": "Pharmaceutical Isolators",
    "materialName": "Pharmazeutische Isolatoren",
    "reference": "Sol",
    "radius": 250,
    "systems": [
      { "name": "La Rochelle", "distance": 16.1 },
      { "name": "FN Virginis", "distance": 26.5 }
    ]
  }
}
```

`material` is the declared (English) name. `materialName` names it in the `language` asked, English without one ([Languages](#languages)). `radius` is the radius actually searched. Elite Intel cuts the list back to the range the user named, numbers it in this order on its HUD overlay, and plots a route to a system when the user names its number.

The search's own errors:

| code | when |
| --- | --- |
| `unsupported_material` | not a declared material |
| `invalid_arguments` | anything but `material`, a positive `radius` and a `language` from [Languages](#languages) |
| `busy` | another HGE search is still running |
| `searches_disabled` | Spansh searches are off in Settings |
| `location_unknown` | the current system is not known yet |
| `replay_mode` | FrameShift is showing a simulated replay |
| `search_failed` | Spansh failed, or its report was not recognized |
| `search_interrupted` | the page was left, or the location changed, before the search finished |
| `search_timeout` | no answer within 25 seconds, before Elite Intel's own 30-second wait runs out |

The client is `findHge` in `src/lib/elite-intel.ts`. It hands the request to the page through `src/lib/hge-voice-search.ts`, which `HgeOperations` picks up once it is mounted.

## Ship builds

Registration also declares two ship-build tools, with no further fields: `{ "name": "frameshift_list_builds" }` and `{ "name": "frameshift_build_parts" }`. Elite Intel offers them only when both are there. Elite Intel decides where to buy the parts. FrameShift only says what the build still needs.

Both read the commander the game is running (the snapshot's active commander) and their **saved** builds, never the unsaved draft. Both open Ships & Builds on its Saved Builds tab. The build is not loaded into the planner, because that would replace a draft the user may not have saved.

`frameshift_list_builds` takes an optional `hull`, as the journal names it (`anaconda`, `type9`), matched to the catalog's hull. It answers with at most 40 builds, newest first:

```json
{ "fid": "F1234567", "builds": [ { "id": "<build id>", "name": "Core mining", "hull": "anaconda", "shipId": 12, "updatedAt": "2026-11-20T18:02:00Z" } ] }
```

`fid` is the game account, the commander key without FrameShift's `:Live` or `:Legacy` suffix. Elite Intel refuses a list for another account. `shipId` is the journal ShipID of the ship the build was made from (`recordedSource.ShipID`), left out for a build that began as an empty hull.

`frameshift_build_parts` takes `buildId`, an optional `shipId`, the ship to compare with, and an optional `language`, the game client's ([Languages](#languages)), which part names are in. It answers:

```json
{ "fid": "F1234567", "parts": {
    "build": { "id": "<build id>", "name": "Core mining", "hull": "anaconda" },
    "hullOwned": true,
    "toBuy": [ { "slot": "core:2", "symbol": "Int_Hyperdrive_Size6_Class5", "name": "Frame Shift Drive",
                 "size": 6, "rating": "A", "cost": 16179531, "kind": "standard" } ],
    "inStorage": [ { "symbol": "Int_Refinery_Size4_Class5", "name": "Refinery", "system": "Borann" } ],
    "engineeringOnly": 3 } }
```

- `toBuy` holds every module of the build that is neither fitted on the compared ship (in any slot) nor in storage, plus the bulkheads when they differ. `symbol` is the game's own module symbol, which Elite Intel matches against Spansh's `ed_symbol`. `mount` (`F`, `G`, `T`) is added for weapons. `kind` is `guardian` for a Guardian module and `powerplay` for a catalog `powerplay` module, because both are sold under conditions of their own.
- A stored or fitted module counts once. A hot stored module is no substitute.
- `engineeringOnly` counts fitted modules that have the right base but not the blueprint or grade the build asks for.
- With no `shipId`, nothing counts as fitted.
- Each part's `name` is in `language`, English without one ([Languages](#languages)). It names the module's kind, as the game does; `size` and `rating` say the rest.

Errors: `invalid_arguments`, `simulated` (replay data), `not_ready` (no snapshot yet), `no_commander`, `unknown_build`, `build_needs_review` (the build fails the schema check), `unknown_ship`, `hull_mismatch`, `loadout_unknown` (no recorded loadout for that ship) and `lookup_failed`. On `hull_mismatch` or `unknown_ship`, Elite Intel asks again without a ship.

The comparison is `buildParts` in `src/lib/build-parts.ts`. The tools are wired in `src/lib/ship-build-voice.ts`.

## Saved routes

Registration also declares three route tools, with no further fields: `{ "name": "frameshift_list_routes" }`, `{ "name": "frameshift_route_waypoints" }` and `{ "name": "frameshift_track_route" }`. Elite Intel offers them only when all three are there. Elite Intel flies the route with its own route handling. It never writes a route into FrameShift.

All three read the commander the game is running and their saved routes, and open the Route Planner. Galaxy Plotter routes are left out, because Elite Intel cannot put a route into the game.

`frameshift_list_routes` takes no arguments. It answers with the carrier and neutron routes in the order the Navigation screen lists them. `position` is the route's place in that on-screen list, counted from 1. The screen also lists Galaxy Plotter routes, so positions can skip numbers; "route 3" is the route with `position` 3, not the third entry in `routes`:

```json
{ "fid": "F1234567", "routes": [ { "id": "<route id>", "position": 1, "name": "Bubble to Colonia", "kind": "carrier", "origin": "Sol", "destination": "Colonia", "waypoints": 46 } ] }
```

`frameshift_route_waypoints` takes `id` and answers with the full list from origin to destination, whatever the saved progress, because a reused route's progress can be weeks old:

```json
{ "fid": "F1234567", "id": "<route id>", "kind": "carrier", "waypoints": [
    { "system": "Sol", "address": "10477373803", "coords": [0, 0, 0], "distance": null, "fuel": null,
      "neutron": false, "refuel": false, "jumps": null, "icy_ring": false, "pristine": false } ] }
```

`address` is the system address as a string of digits, and `coords` is `[x, y, z]`; both are `null` when the file had none (a Spansh CSV route). `icy_ring` and `pristine` are `null` when unknown: a route saved before the fields, or a neutron route. Elite Intel refuses to fly a route with any waypoint missing its address or coordinates, and tells the user to import the Spansh JSON file.

`frameshift_track_route` takes `id` and does what the Track, Resume or Restart button does. It answers `{ "fid": "F1234567", "id": "<route id>" }`. When FrameShift refuses, the error is `track_refused` and the message is FrameShift's own text ("Switch to the plan's ship or duplicate it for the current ship", "This plan belongs to another carrier", a range error), which Elite Intel speaks as it is. Elite Intel asks for tracking only for ship routes and the commander's own carrier, never for a squadron carrier.

Tracking a route that is already completed starts it over, as the Restart route button does. Tracking a route pauses the one tracked before it, which keeps its progress.

Any other failure while tracking is `lookup_failed`, never `track_refused`, so Elite Intel does not speak an internal error as a refusal.

Errors: `invalid_arguments`, `simulated`, `not_ready`, `no_commander`, `unknown_route`, `track_refused` and `lookup_failed`.

The tools are wired in `src/lib/route-voice.ts`.

## Speech

With **Speak through Elite Intel** on, FrameShift's spoken announcements (discoveries, mining, exobiology, Tactical HUD alerts) are voiced by Elite Intel, in the active ship's voice, through its own speech queue. The switch is on by default, because with both apps running the alternative is two voices talking over each other. It is stored as `hudSpeech` in `elite_intel_integration_v1`; only a saved `false` turns it off, so a setting saved by an older build, where off was the default and was stored as nothing, now counts as on. FrameShift still decides what is said and when: its scheduler (`voice_core.rs`) keeps priority, expiry, spacing and the checks that drop a line made stale by a jump, a Commander change or a replay. It hands Elite Intel one line at a time and sends the next only when Elite Intel reports the current one finished.

When Elite Intel is not connected, or does not offer the speech lifecycle below, the same lines go to FrameShift's local speech engine. A line already handed to Elite Intel is never replayed locally. Tactical HUD alerts follow the Tactical HUD notification choices alone while Elite Intel speaks them. Spoken locally, they also need Voice Announcements on, its Other category on and, with "important only", an urgent priority (`speaks_hud_alert` in `voice_core.rs`); alerts queued for Elite Intel that fail those checks are dropped when Elite Intel stops being ready.

### Lifecycle flag

Elite Intel offers the lifecycle by adding `speechLifecycle` to its registration acknowledgement:

```json
{ "version": 1, "type": "integration.registered", "client": "frameshift-command", "ok": true, "speechLifecycle": true }
```

Without it FrameShift speaks locally and sends no announcements.

### Announce

```json
{ "version": 1, "type": "announce", "id": "sp-41", "source": "frameshift-command",
  "text": "Biological signals detected.", "lang": "en", "critical": false, "category": "exobiology" }
```

- `text` is spoken word for word. No language model sees it, and nothing rewords or translates it.
- `lang` is the language `text` is written in: `en`, `ru`, `uk`, `de`, `fr`, `es`, `pt`, `pt-BR` or `it`. Elite Intel reads the line in that language whatever the commander's own language is. Without `lang` it reads it in the commander's language. Another value is refused with `unsupported_language`.
- `critical: true` makes the line mission-critical. It cannot be interrupted by the commander's voice. It interrupts Elite Intel speech in progress and drops queued speech that could be interrupted (VEGA's answers among them), exactly as the commander's voice does, unless a mission-critical line is playing; then it waits for that line. Critical lines are exempt from the rate limit. Without `critical` the line is ordinary system speech, which the commander's voice can interrupt.
- `id` is required for the lifecycle; a line without one gets no `announce_finished`.
- `category` is the line's category in the scheduler: `hge`, `exobiology`, `mining` or `other` (`CATEGORIES` in `voice_core.rs`). Elite Intel narrates exobiology itself, its science officer calling out each sample, so it accepts an `exobiology` line, reports it finished at once with `ok: true` and does not speak it. Every other category is spoken. An Elite Intel older than this field ignores it and speaks every line.

The existing rules still apply: control characters become spaces, at most 300 characters, and at most 5 accepted non-critical lines in any 10 seconds. Elite Intel answers at once with `announce_result`, which means accepted and queued, not heard:

```json
{ "version": 1, "type": "announce_result", "id": "sp-41", "ok": true }
```

Refusals carry `error.code`: `not_registered`, `empty_text`, `text_too_long`, `rate_limited` or `unsupported_language`. FrameShift drops a refused line and moves on.

### Finished

Once an accepted line has left the speech queue, whether spoken to the end, interrupted or cancelled, Elite Intel sends one:

```json
{ "version": 1, "type": "announce_finished", "id": "sp-41", "ok": true }
```

`ok` is `false` only when speech failed (no speech engine running, or synthesis failed). FrameShift does not tell an interrupted line from a finished one, because it replays neither.

### Cancel

FrameShift withdraws a line that went stale before it was heard:

```json
{ "version": 1, "type": "announce_cancel", "id": "sp-41", "source": "frameshift-command" }
```

A queued line is dropped and a playing one stops. A critical line cannot be cancelled. An unknown or finished `id` is ignored. Elite Intel still sends `announce_finished` for a cancelled line. When the FrameShift connection closes, Elite Intel cancels its unfinished lines the same way.

### Limits on FrameShift's side

FrameShift waits at most 25 seconds (its existing speaking limit) for `announce_finished`, counted from sending, then cancels the line and moves on. A line that waits behind a long VEGA answer can therefore be dropped; it would be stale by then. If the socket drops while a line is unfinished, FrameShift records it as cancelled (it may have been heard, so it is not replayed) and speaks the next line locally. The main window reports each line's end to the speech worker as finished, failed, disconnected or undelivered (`EliteIntelLineOutcome` in `speech_elite_intel.rs`). Undelivered means nothing was sent, because Elite Intel had stopped being ready by the time the line reached the main window, for example in the moment after a disconnect; the worker then treats Elite Intel as not ready and speaks that line locally, so it is not lost. A line the worker could not hand to the main window at all counts as failed, because it may have arrived, and is never spoken in both places.

Tactical HUD `Critical` alerts are sent with `critical: true`. Everything else is ordinary speech.

### Language

Every line goes to Elite Intel in FrameShift's speech language (Settings → Language & Voice), rendered from the same translated scripts the local voice speaks, and `lang` names that language: `en`, `de`, `fr`, `es` or `ru`, and `pt-BR` for Brazilian Portuguese, which Elite Intel tells apart from European Portuguese. The worker's mapping is `elite_intel_language` in `src-tauri/src/speech_elite_intel.rs`. The speech test's sentence is in the application language and carries that language beside it (`eliteIntelLanguage` in `src/lib/elite-intel.ts`).

### Where it lives

The scheduler and the choice between Elite Intel and local speech are in `src-tauri/src/voice.rs`; the Elite Intel side of it is `speech_elite_intel.rs`. The main window carries lines to the socket and reports `announce_finished` back (`src/lib/elite-intel.ts`, `src/components/EliteIntelIntegration.tsx`).

## Tactical HUD

Registration also declares `{ "name": "frameshift_tactical_hud" }`. Elite Intel offers its two voice commands, "turn off the FrameShift HUD" and "turn on the FrameShift HUD", only while it is declared. For Elite Intel the choice is whether to use FrameShift's HUD at all. They switch the whole Tactical HUD, never single cards or other settings: the commander sets those up here.

```json
{ "tool": "frameshift_tactical_hud", "arguments": { "action": "hide" } }
```

`action` is `hide` (off) or `show` (on). It changes the **Enable Tactical HUD** setting, exactly as the switch on the Tactical HUD page does (`saveHudSettings`), so the page shows the same state. Turning it on starts the live renderer, as that switch does, and clears an Emergency hide left on from earlier, so the HUD the commander asked for is not kept off screen. No page opens. The answer is:

```json
{ "enabled": true, "visible": true }
```

`enabled` is the setting and `visible` says whether the HUD draws right now, on the desktop or in a headset, both as they stand when FrameShift answers. After `hide`, `visible` is `false`. After turning it on it may still be `false`, with the galaxy map open or the HUD suppressed in that context, so FrameShift waits up to 3 seconds for the renderer to start and report drawing before it answers. There is no `fid`: the HUD is not commander data.

If the HUD switches but the setting cannot be written, the answer still reports the switch, because the HUD did change for this session. The Tactical HUD page shows the save error, and the HUD returns to its saved setting at the next start.

Errors: `invalid_arguments`, `not_ready` (the browser preview, or settings still loading), `hud_failed` (the HUD could not be switched) and `emergency_hidden` (turning it on saved the setting, but an Emergency hide could not be cleared and still keeps the HUD off screen; the commander releases it with **Resume when eligible** on the Tactical HUD page).

The tool is wired in `src/lib/hud-voice.ts`.

While HUD Configuration Mode is open, the editor's visual changes are a temporary draft.
Elite Intel's saved HUD commands continue to write their own settings and the live telemetry and speech
paths remain connected. A command to turn the HUD off also cancels the configuration preview.

### Select a Tactical HUD layout by voice

FrameShift also declares `{ "name": "frameshift_set_hud_mode" }`. Expose the layout commands when the registered FrameShift client advertises this tool. Use the existing version 1 tool call and result exchange, with a unique request ID and the existing five-second timeout.

```json
{
  "version": 1,
  "type": "tool_call",
  "id": "hud-mode-1",
  "target": "frameshift-command",
  "tool": "frameshift_set_hud_mode",
  "arguments": { "mode": "combat", "temporary": true }
}
```

| Voice request | Arguments | FrameShift behaviour |
| --- | --- | --- |
| “Switch to the Mining HUD” | `{ "mode": "mining" }` | Enables the HUD, saves and locks the layout, and ends any temporary override. |
| “Show the Combat HUD for a minute” | `{ "mode": "combat", "temporary": true }` | Uses the existing 60-second override. The saved mode resumes afterwards. Requires an enabled HUD, a display mode other than Disabled, and a live game session. |
| “Put the FrameShift HUD back on automatic” | `{ "mode": "automatic" }` | Enables the HUD, ends any temporary override, and restores Automatic activity selection. |

`mode` must be `mining`, `exobiology`, `combat`, `notifications`, `minimal`, or `automatic`. The optional `temporary` field must be a boolean and defaults to `false`. A temporary request must name a specific layout. Keep the existing `frameshift_tactical_hud` tool for whole-HUD on and off commands. Layout selection follows normal visibility rules, including Emergency hide.

```json
{
  "version": 1,
  "type": "tool_result",
  "id": "hud-mode-1",
  "source": "frameshift-command",
  "ok": true,
  "data": {
    "enabled": true,
    "visible": false,
    "requestedMode": "automatic",
    "effectiveMode": "combat",
    "temporaryMode": "combat"
  }
}
```

`requestedMode` is the saved mode, `effectiveMode` is the layout the resolver selected, and `temporaryMode` is `null` or the active override. `visible` reports the latest live desktop or VR renderer visibility. When a saved choice turns on a HUD that was off or set to Disabled, FrameShift waits up to 3 seconds for the renderer to start and report drawing before it answers, as turning the HUD on does. `false` can mean a map, menu, Emergency hide, or another visibility rule is suppressing it. `null` means FrameShift could not read renderer status. Confirm the selected layout after a successful result. Say that the HUD is visible only when `visible` is `true`. If the result has `ok: false`, use its error message.

Errors include `invalid_arguments` for an unsupported layout or field, `not_ready` for unavailable desktop settings, resolver, or live session, `hud_disabled` when a temporary switch needs the HUD enabled and a display mode selected, and `hud_failed` if FrameShift could not complete the request. The FrameShift adapter is in `src/lib/hud-voice.ts`.

## VR cockpit mirror

While the [cockpit mirror](tactical-hud/COCKPIT-MIRROR.md) is enabled (Tactical HUD page, Virtual reality), FrameShift on Windows also declares `{ "name": "frameshift_mirror" }`. When the commander enables or disables it, FrameShift registers again on the same connection, with or without the tool, so a commander without the mirror is never offered its commands.

```json
{ "tool": "frameshift_mirror", "arguments": { "action": "show" } }
```

`action` is `show`, `hide`, `toggle` or `status`. The first three do what **Show mirror**, **Hide mirror** and the mirror shortcut do; `status` changes nothing. No page opens: the mirror shows whichever page is open. No key is pressed, and the Tactical HUD keeps its own tools. The answer is:

```json
{ "requested": true, "visible": false, "reason": "suppressed" }
```

`requested` is whether the mirror is switched on, `visible` whether it draws right now, and `reason` says why. After a request FrameShift waits up to 3 seconds for the renderer to act on it before it answers.

| `reason` | Meaning |
| --- | --- |
| `visible` | It draws. |
| `hidden` | It is switched off. |
| `starting` | It is switched on and waits for its first picture. |
| `suppressed` | It is switched on and returns by itself: a cockpit panel, a map or the SteamVR dashboard is open, or the game is minimised. |
| `calibration_required` | The seated reference has not been captured since the flight, the headset or the renderer started. |
| `emergency_hidden` | Emergency hide is on. |
| `hud_off` | The Tactical HUD is off, or its layout is Disabled. |
| `vr_off` | The presentation target is the desktop only, or Disabled. |
| `headset_unavailable` | SteamVR, the headset or its tracking is not ready. |
| `not_in_cockpit` | No live game in the headset, or the commander is not flying a ship or fighter. |
| `window_unavailable` | FrameShift's window is minimised, hidden or not responding. |
| `shortcut_busy` | Another program holds the mirror shortcut. The renderer reports only that, so `requested` and `visible` are `null`, and `toggle` changes nothing. `show` and `hide` are still carried out. |
| `unavailable` | The renderer is not running yet, or shows the test preview. |
| `failed` | Windows could not capture the window, or SteamVR refused the picture. |

A mirror that cannot be shown for one of these reasons is an answer, not an error, and nothing is requested: the renderer would drop the request, so it would not appear later either. Errors: `invalid_arguments`, `not_ready` (the HUD's settings are loading, another HUD action or a seat capture runs, or HUD Configuration Mode is open) and `mirror_failed` (the renderer did not take the request, or the mirror never appeared).

The adapter is in `src/lib/mirror-voice.ts`.

## Seat position

The mirror and the VR HUD cards are placed from the seated reference, which **Capture looking straight ahead** captures and every new flight, headset reset or renderer start forgets. While the presentation target includes a headset (Automatic, VR only, or Desktop and VR), FrameShift also declares `{ "name": "frameshift_capture_seat_position" }`, with the mirror on or off, and registers again when that changes. So the commander can capture it from inside the headset.

```json
{ "tool": "frameshift_capture_seat_position", "arguments": {} }
```

It captures the head's position at that moment, as the button does, and answers within about 3 seconds:

```json
{ "captured": true, "reason": "captured" }
```

A capture drops the mirror with the old position. If it was switched on, FrameShift asks for it again in its new place, without waiting for it to appear: `captured` is true even if it does not come back, and the commander can ask for the mirror.

| `reason`, with `captured` false | Meaning |
| --- | --- |
| `suppressed` | A cockpit panel, a map or the SteamVR dashboard is open, or the game is minimised. Without the mirror, also wherever the HUD's visibility settings hide the cards, such as hyperspace. |
| `not_in_cockpit` | No live game in the headset, or the commander is not flying a ship or fighter. |
| `emergency_hidden`, `hud_off`, `vr_off`, `headset_unavailable`, `unavailable` | As for the mirror. |
| `failed` | The renderer did not take it, or did not act in time. |

The codes mean what they mean for the mirror. Without the mirror enabled, the renderer reports only that the cards are suppressed, so FrameShift tells a commander out of a ship or fighter by the vehicle the Tactical HUD last saw in the journal. Until it has seen one, and while the game is still starting, the answer is `suppressed` where the mirror tool would say `not_in_cockpit`.

When one of these is known beforehand, nothing is asked of the renderer and the old position stays. A capture the renderer refuses all the same loses it, and so may a `failed` one: FrameShift asks the renderer to forget the old position before it captures the new one, and a renderer that acts on that too late still forgets it.

While a capture runs, the Tactical HUD counts as busy: the mirror tool answers `not_ready`, and the Tactical HUD page's buttons are unavailable until it is done. Emergency hide still works. Errors: `invalid_arguments`, `not_ready` (as for the mirror, which includes a capture already running) and `capture_failed`.

The adapter is in `src/lib/seat-voice.ts`.

## Scrolling

Registration also declares `{ "name": "frameshift_scroll" }`, with no further fields. It moves the page FrameShift has open, for a commander who cannot reach the mouse: in the cockpit mirror, or with both hands on the stick. No page opens.

```json
{ "tool": "frameshift_scroll", "arguments": { "direction": "down" } }
```

`direction` is `up`, `down`, `top` or `bottom`. `up` and `down` move by most of a screen. The answer says whether anything moved; `false` means the page is already at that end, or fits on the screen:

```json
{ "moved": true }
```

An open dialog scrolls instead of the page under it. A list with its own scroll bar moves once the page is at its end; with several on screen, the largest one does. Errors: `invalid_arguments` and `scroll_failed`.

The adapter is in `src/lib/scroll-voice.ts`. Elite Intel decides whether "scroll down" means this page or its own list.

## Build engineering

Registration also declares `{ "name": "frameshift_build_engineering" }`. Elite Intel offers its engineering commands only when it is declared with the two ship-build tools, since the build is picked from their list. It is the step after the build's parts: what engineering is still to do, and who can do it. Elite Intel plots the route, sets the reminder and keeps the plan on its overlay.

```json
{ "tool": "frameshift_build_engineering", "arguments": { "buildId": "<build id>", "shipId": 12, "language": "de" } }
```

`buildId`, `shipId` and `language` are as for `frameshift_build_parts`. It reads the running commander's **saved** build and opens Engineering on its Engineering Planner tab. It changes nothing: no goal is created and no blueprint pinned. It answers:

```json
{ "fid": "F1234567", "engineering": {
    "build": { "id": "<build id>", "name": "Core mining", "hull": "anaconda" },
    "modules": [ { "slot": "core:2", "journalSlot": "frameshiftdrive", "symbol": "Int_Hyperdrive_Size5_Class5",
                   "name": "Frame Shift Drive", "blueprint": "FSD_LongRange", "blueprintName": "Increased Range",
                   "grade": 5, "experimental": "special_fsd_heavy", "experimentalName": "Mass manager",
                   "fittedBlueprint": "FSD_LongRange", "fittedGrade": 3,
                   "engineer": { "name": "Felicity Farseer", "system": "Deciat", "address": "6681123623626",
                                 "station": "Farseer Inc", "access": "unlocked", "rank": 5, "maxGrade": 5,
                                 "distance": 92.4 },
                   "materials": [ { "symbol": "dataminedwake", "required": 9 } ] } ],
    "materials": [ { "symbol": "dataminedwake", "name": "Datamined Wake Exceptions", "category": "encoded",
                     "grade": 5, "required": 9, "owned": 4, "missing": 5 } ],
    "trades": [ { "category": "encoded", "from": "scandatabanks", "fromName": "Classified Scan Fragment",
                  "give": 36, "to": "dataminedwake", "toName": "Datamined Wake Exceptions", "get": 5 } ] } }
```

- `modules` holds each engineered module of the build not yet engineered as asked on the compared ship: the same base module in that slot, the same blueprint, at least the grade, and the experimental effect when one is asked, leaves it out. With no `shipId`, every engineered module is listed. What is fitted is the recorded `Loadout`, except where an `EngineerCraft` on that ship and slot is newer: the game writes no `Loadout` after crafting, so until the next one the last craft (its blueprint, level and experimental effect) is what is fitted. `journalSlot` is the slot as the journal names it, lower case, which Elite Intel matches `EngineerCraft` on. `experimental` is there only while it is still to apply. `fittedBlueprint` and `fittedGrade` describe the engineering now on the same base module in that slot.
- `engineer` is the planner's pick (`buildEngineerPlan`'s rule): offers that module up to the grade and works that blueprint, unlocked first, then nearest. Absent when none can. `address` is the engineer's system address as digits, absent when FrameShift does not know it. `access` is the `EngineerProgress` state in lower case, `unknown` without a record. `rank` is the workshop grade the commander has unlocked with them, absent when the journal has not given one. `maxGrade` is the grade that engineer offers for the module. `distance` is light years from the current system, absent when unknown.
- Each module's `materials` is what its engineering still costs, for the same grades and effect as below: every material with its journal `symbol` and `required` count, short or not, so Elite Intel can check one engineer's work against the materials it tracks. Additive: an older FrameShift sends none.
- `materials` is the shortfall across every listed module: the blueprint grades above the fitted one on the same blueprint (all planned grades otherwise), plus the experimental. A module past the 64 listed is not counted. Only short materials, and those whose count is unknown (`owned` and `missing` then absent). `category` is `raw`, `manufactured`, `encoded` or `other`.
- `trades` suggests at most one trade per short material, from a same-category material the plan does not need, held in enough quantity, fewest given up; a source is not spent twice. A material short by more than 1,000, or by an unknown count, gets no trade.
- At most 64 modules, 64 materials and 16 trades are sent, the limits Elite Intel keeps.
- Names are in `language` ([Languages](#languages)): modules and materials as for build parts, blueprints from EDDI, experimental effects in English (no source translates them yet).

Errors are the build-parts ones. The logic is `buildEngineering` in `src/lib/build-engineering.ts`, wired in `src/lib/engineering-voice.ts`.

## Find an engineer

Registration also declares `{ "name": "frameshift_find_engineer" }`. Elite Intel asks it who can engineer a module fitted on the commander's ship ("who can engineer my FSD to grade 5?"). Elite Intel matches what the commander said against the fitted modules and sends that module's journal symbol, so no list of module names crosses the socket.

```json
{ "tool": "frameshift_find_engineer", "arguments": { "symbol": "Int_Hyperdrive_Size5_Class5", "grade": 5, "language": "de" } }
```

`symbol` is a journal module symbol: letters, digits and `_` (`[A-Za-z0-9_]`), any case, 1 to 128 characters. `grade` is optional, an integer from 1 to 5. `language` is as for the other tools. It opens Engineering on its Overview tab and changes nothing. It answers:

```json
{ "fid": "F1234567",
  "module": { "symbol": "Int_Hyperdrive_Size5_Class5", "name": "Frameshift-Antrieb" },
  "engineers": [ { "name": "Felicity Farseer", "system": "Deciat", "address": "6681123623626", "station": "Farseer Inc",
                   "access": "unlocked", "rank": 5, "maxGrade": 5, "distance": 92.4 } ] }
```

- `engineers` are the ship engineers whose services include the module's kind at `grade` or above (any grade without one), unlocked first, then nearest, at most 12. Each has the build-engineering `engineer` fields; `maxGrade` is the grade that engineer offers for this module. An empty list means none offers it at that grade.
- `module.name` is the module in `language`, as for build parts.

Errors: `unknown_module` when no catalog module has that symbol, `not_engineerable` when no engineer works on that module at all, and the shared `simulated`, `not_ready`, `no_commander`, `lookup_failed` and `invalid_arguments`. The logic is `findEngineers` in `src/lib/build-engineering.ts`, wired in `src/lib/engineering-voice.ts`.

## Powerplay targets

Registration also declares `{ "name": "frameshift_list_power_targets" }`. Elite Intel asks it for the commander's saved Powerplay targets ("show my Powerplay targets"), numbers them on its overlay, and plots a route to one by number. It takes no arguments: `arguments` is `{}`, as Elite Intel always sends it. It opens the Powerplay page and changes nothing. It answers:

```json
{ "fid": "F1234567", "count": 2,
  "targets": [ { "system": "Diaguandri", "address": "670417429889", "priority": "high", "type": "acquisition",
                 "distance": 18.7 } ] }
```

- Every saved target is listed, whatever the Targets view filters: highest priority first, then nearest to the commander's system, then by name. The page sorts by its own filters from its reference system, so the two orders can differ; a voice list must not leave out a target a forgotten page filter hides.
- `count` is every saved target; `targets` holds the first 50.
- `address` is the system's address (id64) as digits, or null for a target saved without one. `priority` is `high`, `normal` or `low`. `type` is what the target was saved for, `acquisition`, `reinforcement`, `undermining` or `defence`, or null when it was saved from an unfiltered list. `distance` is light years from the commander's system, one decimal, or null when either position is unknown.
- `system` and the position `distance` is measured to come from FrameShift's journal record of that system when it has one, else from the record saved with the target. Dates are not compared: a field the journal's record has replaces the saved one, and a field it lacks keeps the saved value.
- The note is the commander's own text and is not sent. Nor are the system's power and state: Elite Intel shows neither.

Errors: the shared `simulated`, `not_ready`, `no_commander`, `lookup_failed` (also when the saved targets cannot be loaded) and `invalid_arguments` (`arguments` missing, not an object, or with any field). The logic is `voicePowerTargets` in `src/lib/powerplay-voice.ts`.

## Take me there

When a market alert's pop-up shows a station in another system, FrameShift tells Elite Intel which system it is, so the commander can say "take me there" and Elite Intel plots the route. The game can only plot to a system; the station is picked on the left panel once there. The message is not spoken and gets no reply:

```json
{ "version": 1, "type": "alert_destination", "source": "frameshift-command", "fid": "F1234567",
  "system": "Diaguandri", "address": "670417429889" }
```

- `fid` is the game account, as for the other tools. `system` is the market row's system name, trimmed.
- `address` is the system's address (id64) as digits, a string because a JavaScript number loses digits past 2^53. It comes from the market search: Spansh's `system_id64`, EDData's `systemAddress`. A row without one sends nothing.
- A system name over 64 characters, or an address that is not 1 to 19 digits (Elite Intel reads it as a 64-bit number), sends nothing.
- It is sent only when the pop-up is shown (Market Alerts on, the alert enabled, a new match), only for a system other than the commander's, by address or by name, and only while Elite Intel has accepted the registration. Nothing is kept to send later.
- Elite Intel holds the last destination for two minutes and ignores one from an unregistered connection, for another commander, or with a name or address it cannot use.

The destination is `alertDestination` in `src/lib/alert-destination.ts`. `checkMarketAlert` (`src/components/MarketAlerts.tsx`) sends it with `EliteIntelClient.alertDestination`.

## Languages

A tool that answers names of game things takes an optional `language`: the game client's language, which Elite Intel reads from the journal header. It is one of `en`, `fr`, `de`, `es`, `ru` and `pt-BR`, the languages the game ships in. Another value is `invalid_arguments`. Without it, FrameShift answers in English. Today `frameshift_find_hge`, `frameshift_build_parts`, `frameshift_build_engineering` and `frameshift_find_engineer` take it.

A module or material is named, in this order:

1. the name the game itself wrote in journals of that language (`ModuleBuy`, `ModuleSell`, `ModuleStore`, `ModuleRetrieve`, `ModuleSwap`, `FetchRemoteModule`, `StoredModules`, `MassModuleStore`, `MaterialCollected`, `MaterialDiscarded`), the newest one; a name the game left as its own `$...;` token is not a name
2. EDDI's translation (`src/localization/terminology/eddi.json`; modules by their kind, through EDDI's `ModuleDefinitions.cs`)
3. the game's English name (FDevIDs)
4. FrameShift's catalog name

The journal names are `learned` in `src-tauri/src/journal_terminology.rs`, read through the `journal_learned_names` command (`learnedNames`, which checks the answer); when they cannot be read, the other three name it. The order is `voiceGameNames` in `src/lib/voice-game-names.ts`. FrameShift's own words, the page labels, are in FrameShift's display language instead ([Advertised pages](#advertised-pages)). Names the commander chose (builds, routes) and proper nouns (systems, stations, engineers) are never translated.

## Advertised pages

| ID | Page |
| --- | --- |
| `dashboard` | Dashboard |
| `system-search` | System Search |
| `hge-finder` | HGE Finder |
| `missions` | Missions |
| `materials` | Materials |
| `commodities` | Commodities |
| `engineering` | Engineering |
| `ships-builds` | Ships & Builds |
| `mining` | Mining |
| `combat-operations` | Combat Operations |
| `navigation` | Route Planner |
| `explorer` | Explorer |
| `powerplay` | Powerplay |
| `fleet-carrier` | Fleet Carrier |
| `ai-search` | AI Search |
| `market-alerts` | Market Alerts |
| `galaxy-map` | Galaxy Map |
| `settings` | Settings |

Tabs Elite Intel can open:

| Page | Tab IDs |
| --- | --- |
| `materials` | `raw`, `manufactured`, `encoded`, `trade-planner` |
| `commodities` | `buy`, `sell`, `trade-routes`, `my-cargo` |
| `engineering` | `overview`, `engineering-planner`, `unlock-tree`, `pinned-blueprints` |
| `ships-builds` | `my-fleet`, `stored-modules`, `build-planner`, `saved-builds` |
| `explorer` | `overview`, `active-route`, `system-bodies`, `exobiology` |
| `fleet-carrier` | `overview`, `services`, `jump-history` |
| `settings` | `tactical-hud` |

Use registration as the authoritative list. A page's label is its name in FrameShift's display language, as the sidebar shows it (`labelKey` in `eliteIntelPages`), or English where it has no translation; Route Planner keeps its heading's name. A tab's label is the name its button shows, the same way (`labelKey` on the tab); the test `names every advertised page and tab by a key the English catalogue has` holds every page and tab to one. When the display language changes, FrameShift registers again on the same connection with the new labels, and Elite Intel takes that as a quiet replacement. Display labels may differ from internal/legacy sidebar names. Hidden legacy routes, and tabs not listed here, are not public commands.

### Making a page's tabs openable

A tab ID is its on-screen name through `tabId` (`My Cargo` → `my-cargo`); a test holds the list above to that. The page calls `useRoutedTab(page, tabId(current), apply, ready)` from `src/lib/routed-tab.ts` after its own effects: it reports the tab on screen and applies a requested one. A page that loads its saved tab asynchronously passes `ready` only once that load is in, so the saved tab cannot overwrite the request. A request older than two seconds is dropped. Then add the page's `tabs` to `eliteIntelPages`.

## Validation and execution limits

- Only `tool_call` addressed to `frameshift-command` with protocol version 1 and tool `frameshift_open_page`, `frameshift_find_hge`, `frameshift_list_builds`, `frameshift_build_parts`, `frameshift_build_engineering`, `frameshift_find_engineer`, `frameshift_list_power_targets`, `frameshift_list_routes`, `frameshift_route_waypoints`, `frameshift_track_route`, `frameshift_tactical_hud`, `frameshift_set_hud_mode`, `frameshift_mirror`, `frameshift_capture_seat_position` or `frameshift_scroll` can act. The HGE search opens the HGE Finder and searches; the ship-build tools open Saved Builds and read the saved builds; the build-engineering tool opens the Engineering Planner and reads a saved build; the find-engineer tool opens Engineering's Overview and reads the engineers; the Powerplay targets tool opens the Powerplay page and reads the saved targets; the route tools open the Route Planner, read the saved routes and track one; the Tactical HUD tools turn the HUD on or off and select its layout; the mirror tool shows, hides and reports the VR cockpit mirror; the seat position tool captures the seated reference; the scroll tool scrolls the open page. Page-opening arguments must contain one advertised `page` string and, optionally, one `tab` string advertised for that page. Speech messages (`announce_result`, `announce_finished`) only settle lines FrameShift sent; they never start speech or any other action. FrameShift sends these messages unasked: `integration.register` when it connects, and again on the same connection when its display language changes, the cockpit mirror is enabled or disabled, or the Tactical HUD starts or stops showing in a headset (page and tab IDs and labels, and the tools it offers); `announce` and `announce_cancel` for its spoken lines (the line's id, text and language, and whether it is critical); and `alert_destination`, which carries the commander's game account (`fid`), a system name and its address, and nothing else. No journal files, credentials, conversation content, shell commands or arbitrary UI actions are exposed.
- IDs must be nonempty strings of at most 128 characters, without control characters. Invalid JSON, binary frames, oversized text (over 65,536 characters), chatter, missing/invalid IDs and messages for other targets are ignored.
- A call before acknowledgement gets `not_ready`. Other errors are `unsupported_version`, `unknown_tool`, `invalid_arguments`, `unsupported_page`, `unsupported_tab`, `duplicate_request_id`, `busy`, `navigation_timeout` and `navigation_failed`.
- Only one opening can be pending. Another gets `busy`; no work is queued. A local page commit exceeding two seconds gets `navigation_timeout`, leaving time for Elite Intel's five-second timeout. An acknowledgement confirms navigation, not completion of background lookups or data loading.
- The last 128 accepted IDs are remembered only for the current connection. Repeating an ID/page while pending does not execute again; after completion it returns the saved result. Reusing an ID for another page is rejected. Disconnecting discards pending work and the cache; no command is replayed after reconnecting. A tool answer that is ready only after the connection dropped is not sent, not even on the new connection.
- Navigation retains the selected Commander and live/replay mode. It does not import journals, change opt-ins, launch Elite Intel, switch game focus or send page contents. Pages without data retain their normal empty state. Only the main application window owns a socket; overlays do not connect.

## Local Flight Recorder observations

When the user opts in, FrameShift records registration, connection epochs, tool categories,
request outcomes and speech lifecycle events locally. Protocol IDs are mapped in memory to
numeric references scoped to the current recorder and connection. Journal content, FIDs,
tool arguments and returned data, addresses, labels, error text and speech text never enter
these observations. A late HGE completion is checked against its own pending search so a
reused request ID after a reconnect cannot complete the new search.

The v1 WebSocket messages are unchanged. No recorder metadata is sent to Elite Intel.
Tool and announcement IDs occupy separate local namespaces within each connection epoch.
Missing announcement matches produce SpeechUnmatched without a request reference. Unknown
protocol versions cannot complete speech. Rust records arrival UTC and monotonic elapsed
time. Client durations use the local monotonic clock, so a UTC correction cannot reverse
a request interval. An application release is not a protocol version.

There is no combined chronology. Local numeric references are unsuitable as cross-app join
keys. Combining evidence requires both maintainers' consent, independently authorized
decoded summaries, compatible versions and explicit treatment of clock skew and unmatched
events. No shared key, automatic exchange or new correlation field is implemented.
The synthetic server checks for accidental diagnostic fields. See
[Flight Recorder](FLIGHT-RECORDER.md) for capture limits and test commands.

## Checks

The client/Settings tests cover disabled defaults, protocol validation, commit-gated results, all advertised pages, duplicate IDs, preference failures, retry cancellation, registration timeouts and late callbacks. They also cover each tool's declaration, argument checks, answers and refusals: HGE search, ship builds, build engineering, finding an engineer, Powerplay targets, saved routes, Tactical HUD controls, the cockpit mirror, the seat position and scrolling; that an answer ready after a reconnection is dropped; and that an alert destination is sent only once registered. The adapters behind the tools have their own tests (`ship-build-voice`, `build-engineering`, `engineering-voice`, `powerplay-voice`, `route-voice`, `hud-voice`, `mirror-voice`, `seat-voice`, `scroll-voice`, `voice-game-names`, `alert-destination`), `MarketAlerts.test.ts` checks when a market alert sends its destination, and the market search's Rust tests check the system address it keeps. Browser tests use a real local synthetic WebSocket server, navigate all advertised pages, check retained replay/Commander context, exercise persistence/reconnection, scroll an open page, check that the Tactical HUD tools are declared and refused in the browser preview and that the mirror and seat position tools are not declared there, check the refusal and the page shown for build engineering, finding an engineer and Powerplay targets, and check 1440/1080/560-pixel layouts.

```powershell
npm run check
npm test -- --maxWorkers=2 src/lib/elite-intel.test.ts src/components/EliteIntelIntegration.test.tsx src/lib/ship-build-voice.test.ts src/lib/route-voice.test.ts src/lib/hud-voice.test.ts
npm run test:ui -- tests/ui/elite-intel.spec.ts --workers=1
```

The compatible server is `tests/elite-intel-server.mjs`. It is test-only and excluded from installed assets. Actual spoken assistant-to-page acceptance requires the Elite Intel developer's extension; this work does not install or modify Elite Intel.

Initial Preview validation on **26 November 2026**:

| Check | Result |
| --- | --- |
| TypeScript (`npm run check`) | Passed |
| Full frontend suite | 753 tests across 88 files passed, including 15 integration/client/Settings tests |
| Integration, sidebar and voice Settings browser checks | 17 passed |
| Combined Preview installer | 0.12.3-preview.1 built successfully |
| Packaged Windows application with compatible synthetic server | All 18 advertised pages, real CSP/WebSocket registration, duplicate/unknown-command handling, manual disconnect/connect, retained Commander/replay context and settings across restart passed |
| Data isolation | Synthetic journals were unchanged; production and actual Elite Intel were not modified; no installer executed by tests |

The reproducible packaged check is `node scripts/elite-intel-smoke.mjs`, after building Preview. It needs Tauri WebDriver (`TAURI_DRIVER`) and a WebView2-compatible Edge WebDriver (`EDGE_DRIVER`), using isolated data under `.tools/elite-intel/`. The [native receipt](elite-intel-native-acceptance.json) includes the delivered installer's SHA-256. [Packaged Settings screenshot](screenshots/elite-intel/native-connected.png).
