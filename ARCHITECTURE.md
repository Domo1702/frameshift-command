# FrameShift Command architecture

How the application is put together, for people and agents changing it. `AGENTS.md` sets the branch, build and release
rules; `CODING_STANDARD.md` sets how code is written. This file says where things live and which way data flows, so a
change lands in the right layer. When a change makes this file wrong, update it in the same change set
(`CODING_STANDARD.md`, "Documentation").

## At a glance

FrameShift Command is a Tauri 2 desktop app for Elite Dangerous commanders, on Windows and (experimentally) Linux.

```text
  Elite Dangerous (game)                  Outside services (opt-in, read-only)
  Journal.*.log, Status.json,             Spansh, EDSM, EliteHub, Canonn, OpenAI
  Cargo.json, Market.json ...                         ^
        |  read-only                                  |  src-tauri/src/http.rs, provider_cache.rs
        v                                             |
  +------------------------------- Rust (src-tauri/src) --------------------------------+
  | journal.rs  ->  state.rs GalaxyState  ->  db.rs (SQLite WAL)                        |
  |  watcher        reducer + projections     events, checkpoints, projections, prefs  |
  |                        |                                                            |
  |                        +--> alert_rules.rs  (when an alert fires, severity, cooldown)|
  |                        +--> hud_telemetry.rs / tactical_hud_desktop.rs --> HUD helper|
  |                        +--> voice*.rs (speech)                                       |
  |                        +--> desktop.rs publish() --> snapshot_stream.rs diffs        |
  |  #[tauri::command]s in desktop.rs and *_desktop.rs; errors as error.rs AppError      |
  +------------------------------|---------------------------------|--------------------+
                                 | Tauri invoke / events            | private pipe / Unix socket
                                 v                                  v
  React front end (src/)                                  native/tactical-hud (C++20)
  main window + overlay windows (?view=...)               transparent in-game overlay
  src/lib/bridge.ts  -> feature clients in src/lib
  src/components     -> screens and panels
        ^
        | local WebSocket ws://127.0.0.1:7497 (opt-in)
  Elite Intel (separate app, voice assistant)
```

Production needs no Node, Python or server. The browser build (`npm run dev`) runs against a simulated backend
(`src/lib/preview-backend.ts`) and never reads journals.

## Hard rules every change keeps

- **Journal files are read-only.** Nothing opens a game file for writing. The game is never controlled: no key
  injection, no process inspection. Navigation hotkeys are opt-in OS hotkeys only (`navigation_hotkeys.rs`).
- **Preview is isolated** from production data, credentials and updates (`AGENTS.md`, `docs/PREVIEW.md`). The build's
  identity decides the data folder and the keyring service name (`credentials.rs`).
- **Local-first.** Network lookups are off until the user opts in, each provider separately. Commander history and
  inventory are never sent to galaxy providers. API keys live in the OS keyring, never in SQLite or browser storage.
- **Rust owns the facts and the rules; TypeScript displays them.** Journal interpretation, persistence, alert rules
  (maintainer decision D4 in `code-audit.md`) and provider networking are Rust. The front end renders, holds UI state
  and handles the commander's responses.

## Back end (`src-tauri/src`)

One crate. The `desktop` feature adds Tauri, the watcher, windows and commands; without it the crate builds only the
pure library and its tests (see the `WHY:` at the top of `lib.rs`). Modules ending in `_desktop.rs`, and `desktop.rs`
itself, are the Tauri edge; the module of the same name without the suffix is its logic. Keep that split: logic modules
take plain arguments and return values, so they test without Tauri.

### Journal pipeline

1. **Ingestion** (`journal.rs`, `journal_index.rs`). Finds the journal folder (Windows default or Proton/Steam on
   Linux), reads files in journal time order (`journal_name_order`: the pre-2022 `Journal.YYMMDDhhmmss` names
   sort before the later `Journal.YYYY-MM-DDThhmmss` ones), and validates a per-generation byte checkpoint with a
   scoped file ID and bounded fingerprints. Unchanged files skip parsing. Incomplete lines wait for their newline,
   except a whole record at the end of a file the archive reads, which the game has finished with. Blank and
   zero-filled lines are skipped, a NUL in place of a record's opening brace is repaired, and other malformed
   complete lines become diagnostics. Retry re-reads files with diagnostics from the start. Truncation and replacement stage a new generation before switching the
   visible history. A missing file keeps its committed data. Companion files (`Status.json`, `Cargo.json`, ...) are
   reconciled after replay against a matching commander and a newer timestamp. The owned worker in
   `journal_worker.rs` runs discovery, catch-up and the watcher loop in `desktop.rs`. A new connection cancels
   the active request and replaces the single pending selection. The watcher feeds changed paths through a bounded
   channel. The scheduler services the current tail before a recent or historical slice and checks the active file
   every 125 ms on both platforms. Bounded directory enumeration repairs lost hints and detects rotation. A
   generation's first observed extent is silent. The next complete records can be admitted to live dispatch
   through the existing freshness checks. On Windows, `game_clock.rs` uses advancing live timestamps
   to estimate the PC clock offset. Confirmed samples expire and a wall-clock step clears the estimate. The watcher
   uses corrected game time for freshness comparisons and reports large offsets in Journal Connection settings.
2. **Reduction** (`state.rs`). `GalaxyState::apply` folds one event into the authoritative state. It is deterministic:
   live and current-session records update the active projection. Earlier history is indexed without reducing it
   into that projection. The ordered worker pins a generation and rowid ceiling, then reads bounded pages in journal
   file (`source_order`), byte and digest order. It releases each SQLite read transaction before reducing the page into its private database.
   Generation and byte position
   identify an event, so independent records with the same payload still count. State is per commander (FID) with
   separate `:Live` and `:Legacy` namespaces. A new journal keeps the last commander selected until the next login
   (`awaiting_login`), so a session that ends at the main menu does not blank every page, and events before the
   login are not credited to anyone. A directory switch starts with its own journal context. Large maps are `Shared<T>`
   (`shared.rs`, copy on write) so cloning the state is cheap.
3. **Projections.** Feature state is built from the same events by focused modules: `current_system.rs`, `ships.rs`,
   `missions.rs`, `inventory.rs`, `profile.rs`, `signals.rs`, `carrier.rs`, `explorer.rs`, `powerplay.rs`,
   `navigation.rs`, `operations.rs` and `mining_intel.rs` (the authority for mining facts, decision D3),
   `surface_body.rs`, `route_knowledge.rs`. Journal field reading goes through `journal_fields.rs`; system and body keys
   through `system_address.rs`; Status flags through `status_flags.rs`. Journal fields a module does not declare stay
   in `other`, with the journal's own spelling.
4. **Persistence** (`db.rs`, `db/journal_write.rs`, `migrations/`). SQLite in WAL mode. Live events, checkpoints and
   affected projections commit in one transaction. An archive batch commits its events and offset with durable
   projection work. Resource profiles bound archive records, bytes, parsing time and polling delay. Shadow
   projection rows transfer in bounded transactions. A revision barrier exchanges the
   projection and its indexes after reconciling live appends. Preferences are durable in SQLite (decision D5); the front end reads and writes them
   through commands. Stored journal sources are ordered by the generated `source_order` column (migration 010),
   never by `source` text. Schema changes are a new numbered migration; applied migrations are never edited. A corrupt
   database is never overwritten: it can be exported or moved aside for a reimport.
5. **Publication** (`desktop.rs` `publish`). The snapshot reports live readiness separately from archive progress
   and errors. The archive publishes its ordered baseline at the projection barrier. Until then its progress is
   published as a connection change alone (`publish_connection`), without serializing or comparing the state.
   The main window receives revisioned snapshot diffs or fetches a large snapshot in bounded chunks. It shows each
   fetched snapshot at once and applies the diffs that arrived during the fetch (`snapshot-stream.ts`). Every window
   reads chunks from one stored copy per revision; a replaced copy answers `StateChanged` and the read starts over.
   `snapshot_stream.rs` keeps the full transport state. Each open overlay gets its own projection
   (`surface.rs`, `explorer_overlay.rs`, `carrier_overlay.rs`, `navigation_overlay.rs`).

The replay ("simulated") mode runs the same pipeline on a separate in-memory database (`Runtime::replay`), so a replay
can never touch real data. Commands that must not act on replay data return the `replay_active` error code.

### Reactions to the journal

- **Alerts** (`alert_rules.rs`): which observations become gameplay alerts, their area, severity, cooldown and delivery
  channels. The Tactical HUD cards, the Operations popup and voice all take their decision from here. Some older
  producers still sit in the front end (arrival, Explorer discovery, Navigation, Powerplay, community exobiology, HGE);
  move one here when its module is being worked on anyway, never add a new one to TypeScript.
- **Tactical HUD** (`hud_telemetry.rs`, `hud_adaptive.rs`, `hud_exobiology.rs`, `combat_intel.rs`, `combat_rewards.rs`, `hud_notifications.rs`, `tactical_hud.rs`,
  `tactical_hud_desktop.rs`): builds the HUD scene from the journal and Status, gates live visibility on the game
  session and window state, and supervises the native helper in `native/tactical-hud` (D3D11/DirectComposition on
  Windows, OpenGL/GLX/XShape on Linux, XWayland on Wayland). Details: `docs/tactical-hud/ARCHITECTURE.md` and
  `docs/tactical-hud/OVERLAY-IPC-PROTOCOL.md`. The experimental SteamVR adapter consumes the same revisioned HUD
  scene: the native helper handles compositor discovery, tracking and spatial overlays, and the Rust supervisor
  supplies the shared visibility gate ([Tactical HUD VR architecture](docs/tactical-hud/PHASE-7-IMPLEMENTATION.md)).
  The main window serializes preference writes and coalesces the latest presentation. A successful write and an
  accepted presentation are independent outcomes. The parent validates the reserved demonstration card ID,
  independent of display language, and records the last validation attempt. Diagnostic exports separate saved,
  requested and accepted settings from renderer status. See [the HUD hotfix report](docs/tactical-hud/V2.0.1-HOTFIX-COMPLETION-REPORT.md).
- **Voice** (`voice_core.rs` scripts and scheduling, `speech_messages.rs` announcement copy rendered when a line is
  dispatched, `voice.rs` delivery, `speech_elite_intel.rs` speaking through Elite Intel, `speech_local.rs` Supertonic
  inference, `speech_windows.rs` Windows WAV playback, `speech_player.rs` Linux playback, `voice_library*.rs` the
  managed voice pack). One worker decides what FrameShift says and when; `route` in `voice.rs` decides who speaks it.
  While Elite Intel is connected and ready for speech (**Speak through Elite Intel**, on by default), each line goes
  to Elite Intel, carried over the main window's socket, so the two apps never speak over each other. Otherwise, and
  for a voice preview, the local Supertonic voice speaks; a line Elite Intel never received falls back to it too.

### Outside services

- One HTTP client constructor (`http.rs`), one cache and request pacing (`provider_cache.rs`), process-wide Spansh
  pacing (`spansh_gate.rs`).
- `providers.rs`: allowlisted EDSM and Spansh read-only searches with typed filters, bounded radius and responses.
  `markets.rs` (commodities), `powerplay_provider.rs` (EliteHub GraphQL), `exobiology_provider.rs` (community data).
- `ai.rs` / `ai_tools.rs`: optional AI Search with bounded, read-only tools; proposals need the user's review.
- Each lookup checks its own consent. Responses are validated before use and cached with provenance (provider, source
  ID, retrieval time).

### Commodity history

The main window records validated reports through `market-history.ts` when enabled. The native
`market_history` command checks commander scope and releases the journal lock before background SQLite I/O.
`market_history.rs` owns the adjacent, independently versioned `market-history.sqlite` WAL database.
Its numbered migrations use the `market_history_` prefix and SQLite user_version, separate from the main
schema_version sequence so earlier clients and journal recovery remain independent. Historical data is
read on demand and never populates current market rows. See [market history](docs/COMMODITIES-2.0.4-MARKET-HISTORY.md).

### Commands and errors

- Commands are registered in `desktop.rs`; `npm run types` regenerates `src/lib/generated/commands.ts`, so the front
  end can only call commands that exist.
- `desktop_startup.rs` opens and prepares SQLite on an owned background worker. The existing preference table is
  available on its own WAL connection while cached projections load. The local runtime becomes ready independently
  of journal discovery and archive completion. Separate bounded command queues keep feature, preference, and Explorer history
  commands off the WebView event loop. Startup, command and journal workers share a shutdown deadline.
- Every command fails with `AppError` (`error.rs`): a stable `ErrorCode` the front end and integrations may branch on,
  the English message (for logs, bug reports and Elite Intel), and, for a failure the commander can act on, a
  `LocalizedMessage`: a catalogue key and its values, which the front end translates when it shows the error
  (`AppError::localized(code, presentation)`). `error.rs` describes the mixed model: logic modules with such failures
  return `CommandResult`, diagnostic-only modules keep `crate::db::Result`. Internal details (SQL, paths, stack
  traces) never cross the boundary. Technical failures are logged once at their handling boundary through `tracing` (`logging.rs`,
  daily files, seven kept).
- Anything else Rust explains to the commander travels as a typed reason code exported through `ts-rs`, never as
  English text: for example `HudActivityReason` (why the adaptive HUD chose its layout), `MiningReason` and
  `MiningCaveat` (mining advice), `PowerplayReportNote`. The front end words each code through a catalogue key named
  in the type's doc comment (`overlay:hudTerms.activityReason.<code>`).

### Flight Recorder

The optional diagnostic recorder in `flight_recorder.rs` starts with desktop storage. Its worker owns
channel-specific consent, the writer lock and rotating segments. Rust producers submit fixed-size
observations with a nonblocking send. The writer assigns durable sequence numbers and emits gap counts.
Dedicated journal, HUD supervisor and voice threads bind a producer from `flight_recorder/trace.rs`.
Route commands, provider calls and WebView recovery use a generation-bound span across task switches.
Domain projections, playback and VR observations use closed wire types. They are timeline evidence only.
The main window uses `flight_recorder` for consent, status and deletion. The rate-limited
`recorder_boundary` command accepts only Rust-generated snapshot and Elite Intel observation
types from `src/lib/flight-recorder.ts`. Raw snapshots, journal data and free text are excluded.
The main window's Support & Diagnostics group uses `src/lib/support.ts` to call
`review_bundle` and `save_bundle` in `flight_recorder/bundle.rs`. The worker snapshots file
lengths. A separate blocking task reads verified records, rebuilds a fixed package and seals
it using an embedded public recipient. A one-use token selects the reviewed ciphertext for
a native save dialog. The HUD JSON report is view-only. The client has no private-key interface.
See [Flight Recorder](docs/FLIGHT-RECORDER.md) for retention, privacy and coverage and
[the bundle format](docs/FLIGHT-RECORDER-BUNDLES.md) for key provisioning and validation.

The maintainer-only [offline replay example](docs/FLIGHT-REPLAY.md) uses the separate
`offline-replay` feature without `desktop`. Its library entry in `flight_recorder/offline.rs`
shares the schema, wire enums, FSLK decoder and typed package reader. It excludes recorder
storage and desktop services. Only the CLI reads an operator-selected file and key stream.
`replay.rs` checks supported decisions with the existing HUD policy and runs a separate
embedded fixture against the memory database. No replay command is registered in Tauri.

## Front end (`src`)

React 19, TypeScript in strict mode, Vite, Tailwind, Zustand, TanStack Query. ESLint (typescript-eslint, react-hooks)
covers all of `src`, `tests` and `scripts`; non-null assertions are forbidden in production `src`.

- **Entry** (`main.tsx`). Renders the main shell with bundled translations, then applies the saved locale and
  rehydrates settings independently of the journal. Startup and connection state tell the active view when its data
  is pending. Until hydration, shell navigation does not persist defaults over existing settings. The same bundle
  serves the main window and overlay windows; `?view=` picks which (`surface-tracker`,
  `exobiology-tracker`, `notification-overlay`, `carrier-overlay`, `navigation-overlay`).
- **Shell and pages** (`App.tsx`). The sidebar and page switch; the `Page` union in `src/lib/types.ts` lists every
  page. Pages that expose tabs to integrations use `useRoutedTab` (`src/lib/routed-tab.ts`).
- **The boundary to Rust** (`src/lib/bridge.ts`). `command()` is the one way to call the backend (Tauri `invoke` on the
  desktop, `preview-backend.ts` in the browser); it turns failures into a typed `CommandError` (`command-error.ts`):
  its `code`, the backend's English `message` and, when sent, a `LocalizedMessage` presentation.
  `subscribe()` delivers snapshots. Components do not call `invoke` or `fetch` themselves: each feature has typed
  client functions in `src/lib` (for example `carrier-client.ts`, `surface-client.ts`) that validate what comes back.
- **Errors on screens** (`src/lib/localized-text.ts`). A front-end failure the commander sees is a `LocalizedError`:
  a catalogue key (`CatalogueKey`, any namespace) and its values, with the English master's wording as `message`.
  Every caught error reaches the screen through `localizedErrorText(i18n, e)`, which translates a `LocalizedError`
  or a `CommandError`'s presentation in the current language and shows anything else by its message. Errors are not
  translated when created, and `String(e)` is never shown.
- **Shared types.** Rust is the single source of truth: types derive `ts_rs::TS` and are generated into
  `src/lib/generated/` by `npm run types`. Never edit generated files or hand-mirror a Rust type in TypeScript.
  Records from outside sources read field by field use `SourceRow` (`src/lib/source-row.ts`); Spansh rows use
  `SpanshRow` (`src/lib/spansh.ts`). Closed sets use the helpers in `src/lib/closed-sets.ts`.
- **State.** Server state (provider lookups) goes through TanStack Query. Snapshot state comes from `subscribe()`.
  UI state lives in Zustand stores: the global `useApp` (`src/lib/store.ts`) plus per-feature workspaces
  (`explorer-workspace.ts`, `hge-workspace.ts`, `mining-console.ts`, `ships-studio.ts`, `system-workspace.ts`),
  persisted to SQLite through `settings-storage.ts`, not `localStorage`. `useApp` is being split one slice at a time
  when its feature is worked on; a new feature gets its own store rather than a new slice in `useApp`.
- **Logic vs view.** Pure domain logic lives in `src/lib/<feature>.ts` with a colocated `<feature>.test.ts`. Hooks
  (`use-*.ts`) hold stateful logic and live in `src/lib` (`use-now.ts`, `use-module-names.ts`,
  `use-operations-cockpit.ts`), never exported from a component file; a hook only one component folder uses may sit in
  that folder (`tactical-hud/settings/use-set-config.ts`). Components in `src/components` render, grouped by feature
  folder where a feature has several: `explorer/`, `operations/` (the Live Mining and Combat Operations cockpit and
  the mining workspace), `powerplay/`, `studio/`, `system-search/`, and `tactical-hud/`, which has a folder per
  settings area (`settings/`, `exobiology/`, `mining/`, `combat/`) and keeps the form and readout pieces they share in
  `HudControls.tsx`. Screen words that need a hook are `use-<feature>-text.ts` hooks in `src/lib`
  (`use-system-text.ts`, `use-market-text.ts`, `use-studio-text.ts`, `use-powerplay-text.ts`,
  `use-explorer-text.ts`, `use-cockpit-text.ts`, and `use-engineering-copy.ts`), with any pure part beside them
  (`system-text.ts`, `powerplay-text.ts`, `explorer-text.ts`). Component tests that need TanStack Query render inside
  `QueryWrapper` (`src/test/query-wrapper.tsx`). Bundled reference data is `data/*.json`, read by both Rust
  (`reference_data.rs`) and the front end.

## Localization

`src/localization/terminology/` resolves game entity labels by canonical category
and identifier. `journal_terminology.rs` reads same-file language evidence for
accepted observations through the desktop bridge. The terminology registry
keeps its own version and provenance. [Game terminology](docs/localization/LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md)

`localization.rs` and `localization_desktop.rs` resolve the display and speech locale from SQLite preferences, OS language, and accepted journal header metadata. Every webview opens against the current revision via `src/localization/session.ts`. React uses bundled, typed i18next resources. Locales whose `readiness` in `src/localization/registry.json` is `available` show in every build; all five translations are, and ship without native-speaker review. See the [localization architecture](docs/localization/LOCALIZATION_ARCHITECTURE.md).

- **Numbers and dates** go through `src/localization/formatters.ts`: components call `useDisplayFormat()`
  (`use-display-format.ts`), code outside React `displayFormat(language)`. English uses FrameShift's own fixed
  formats, never the operating system's.
- **Game values no catalogue names** (journal tokens such as `$economy_HighTech;`, provider identifiers) are spelled
  out as words by `spelledOut` in `src/localization/game-text.ts`, never shown raw. `useGameText()`
  (`use-game-text.ts`) names faction states, classifications and star classes for System Search, the HGE Finder and
  the Explorer.

## Elite Intel integration

FrameShift is a WebSocket client of Elite Intel's local server (`ws://127.0.0.1:7497`, loopback only, off by
default). Only the main window connects. FrameShift registers its pages, tabs and tools; Elite Intel's assistant then
calls narrow tools. The client is `src/lib/elite-intel.ts`, whose `toolHandlers()` lists every tool it answers, each
wired to an adapter in `src/lib` that `EliteIntelIntegration.tsx` supplies:

| Tool | Adapter |
| --- | --- |
| `frameshift_open_page` (a page, or a tab of it) | `elite-intel.ts` itself, with `routed-tab.ts` |
| `frameshift_find_hge` | `hge-voice-search.ts` |
| `frameshift_list_builds`, `frameshift_build_parts` | `ship-build-voice.ts` |
| `frameshift_build_engineering`, `frameshift_find_engineer` | `engineering-voice.ts`, with the logic in `build-engineering.ts` |
| `frameshift_list_power_targets` | `powerplay-voice.ts` |
| `frameshift_list_routes`, `frameshift_route_waypoints`, `frameshift_track_route` | `route-voice.ts` |
| `frameshift_tactical_hud` (turn the HUD on or off) | `hud-voice.ts` |
| `frameshift_set_hud_mode` (select a saved or temporary HUD layout) | `hud-voice.ts`, through the existing HUD settings and adaptive resolver |

Game names in tool answers come from `voice-game-names.ts`. Besides answering tools, FrameShift sends two things of
its own: the speech requests described under Voice above, and, when a market alert points at another system, an
`alert_destination` message (`alert-destination.ts`, sent from `MarketAlerts.tsx`) so the commander can say "take me
there". The protocol, validation limits and error codes are in `docs/ELITE-INTEL.md`, which is the contract: change it
together with the code. A separate local action console uses the existing HUD controller and module APIs without
requiring a peer ([Phase 6 implementation](docs/tactical-hud/PHASE-6-IMPLEMENTATION.md)).

**This integration is in active development.** Deep integration between FrameShift Command 2.0.0 and Elite Intel 2.0
is an ongoing joint project, and what it should do is still being worked out in play. Expect tools, payloads, the
split of responsibilities between the two apps, and HUD involvement to shift. For agents this means:

- Treat the current tool set as today's agreement, not a fixed design. Do not build speculative generality around it.
- Keep each tool narrow, validated and read-only toward the game, as `docs/ELITE-INTEL.md` "Validation and execution
  limits" describes. A new capability needs agreement with the Elite Intel side; do not invent protocol on one side.
- When a tool changes, update `docs/ELITE-INTEL.md`, the tests (`src/lib/elite-intel.test.ts`,
  `src/components/EliteIntelIntegration.test.tsx`, `tests/ui/elite-intel.spec.ts`) and the synthetic server
  (`tests/elite-intel-server.mjs`) in the same change.

## Tests and checks

| Layer | Where | Run |
| --- | --- | --- |
| Rust unit | `#[cfg(test)] mod tests` beside the code, or a sibling `<module>_tests.rs` | `cargo test --manifest-path src-tauri/Cargo.toml --features desktop` |
| TypeScript unit | `src/**/<name>.test.ts(x)` (Vitest, jsdom) | `npm test` |
| UI | `tests/ui/*.spec.ts` (Playwright) with fixtures in `tests/` | `npm run test:ui` |
| Packaged app | `scripts/*-smoke.mjs` (decision D6) | see `docs/SMOKE-TESTS.md` |
| Gates | | `npm run check`, `npm run lint`, `npm run format:check`, `cargo fmt --check`, `cargo clippy --all-targets --all-features -- -D warnings` |

CI: `.github/workflows/checks.yml`, `windows-check.yml`, `linux-build.yml`, `windows-preview.yml`. Tester installers
for both platforms: `docs/PREVIEW-BUILDER.md`. Verification traces against real journals read copies; journals stay
read-only.

## Where a change goes

| You want to | Put it in |
| --- | --- |
| Read a new journal event or field | the owning projection module in Rust, via `journal_fields.rs`; export the type with `ts-rs` |
| Store something durable | `db.rs` plus a new migration in `src-tauri/migrations/` |
| Add or change an alert | `alert_rules.rs` |
| Call an outside service | a Rust provider module using `http.rs` and `provider_cache.rs`, behind its own consent |
| Expose data to a screen | a command in the matching `*_desktop.rs` (or `desktop.rs`), then `npm run types`, then a typed client function in `src/lib` |
| Add a screen | a `Page` in `src/lib/types.ts`, the switch in `App.tsx`, a component in `src/components` |
| Remember a UI preference | the feature's Zustand store, persisted through `settings-storage.ts` |
| Expose something to Elite Intel | agree it with the Elite Intel side first, then `src/lib/elite-intel.ts` and `docs/ELITE-INTEL.md` |

## Further reading

- `docs/README.md`: index of feature docs.
- `docs/tactical-hud/`: HUD architecture, IPC protocol, visibility rules.
- `docs/DATA-SOURCES.md`: bundled data, its sources and licences.
- `docs/API-CONFIGURATION.md`: provider consent and keys.
- `code-audit.md`: the 2026 code audit, maintainer decisions D1 to D7 and the findings still open.
