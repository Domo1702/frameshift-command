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

1. **Ingestion** (`journal.rs`). Finds the journal folder (Windows default or Proton/Steam on Linux), reads files in
   filename (chronological) order, frames complete lines only, and keeps byte checkpoints per file. Incomplete lines
   wait for their newline; malformed complete lines become diagnostics and are skipped. Truncated or replaced files
   restart; stored source hashes stop double application. Companion files (`Status.json`, `Cargo.json`, ...) are
   reconciled after replay against a matching commander and a newer timestamp. The watcher thread in `desktop.rs`
   (`connect`) feeds changed paths through a bounded channel. On Windows, a 250 ms fallback checks the active
   journal, its previous file and companion snapshots. Journal discovery refreshes once a second during quiet
   periods and filesystem notifications can deliver new files immediately. The fallback reads journal contents
   through the byte checkpoint and compares companion contents before reconciling an idle snapshot. A full scan
   remains the overflow and periodic recovery path. On Windows, `game_clock.rs` uses advancing live timestamps
   to estimate the PC clock offset. Confirmed samples expire and a wall-clock step clears the estimate. The watcher
   uses corrected game time for freshness comparisons and reports large offsets in Journal Connection settings.
2. **Reduction** (`state.rs`). `GalaxyState::apply` folds one event into the authoritative state. It is deterministic:
   new historical files trigger a replay of stored events in timestamp and source-position order, never deltas on top
   of current balances. Source position is identity, so two identical legitimate events at different offsets both
   count. State is per commander (FID) with separate `:Live` and `:Legacy` namespaces. Large maps are `Shared<T>`
   (`shared.rs`, copy on write) so cloning the state is cheap.
3. **Projections.** Feature state is built from the same events by focused modules: `current_system.rs`, `ships.rs`,
   `missions.rs`, `inventory.rs`, `profile.rs`, `signals.rs`, `carrier.rs`, `explorer.rs`, `powerplay.rs`,
   `navigation.rs`, `operations.rs` and `mining_intel.rs` (the authority for mining facts, decision D3),
   `surface_body.rs`, `route_knowledge.rs`. Journal field reading goes through `journal_fields.rs`; system and body keys
   through `system_address.rs`; Status flags through `status_flags.rs`. Journal fields a module does not declare stay
   in `other`, with the journal's own spelling.
4. **Persistence** (`db.rs`, `migrations/`). SQLite in WAL mode. Accepted events, checkpoints and affected projections
   commit in one transaction. Preferences are durable in SQLite (decision D5); the front end reads and writes them
   through commands. Schema changes are a new numbered migration; applied migrations are never edited. A corrupt
   database is never overwritten: it can be exported or moved aside for a reimport.
5. **Publication** (`desktop.rs` `publish`). After a change, the main window gets a snapshot diff
   (`snapshot_stream.rs`, transport only; stored state is never pruned) and each open overlay gets its own projection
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
  `docs/tactical-hud/OVERLAY-IPC-PROTOCOL.md`.
- **Voice** (`voice_core.rs` scripts and scheduling, `voice.rs` delivery, `speech_local.rs` Supertonic inference, `speech_windows.rs` Windows WAV playback, `speech_player.rs` Linux playback, `voice_library*.rs` the managed voice pack). One local worker handles FrameShift speech.

### Outside services

- One HTTP client constructor (`http.rs`), one cache and request pacing (`provider_cache.rs`), process-wide Spansh
  pacing (`spansh_gate.rs`).
- `providers.rs`: allowlisted EDSM and Spansh read-only searches with typed filters, bounded radius and responses.
  `markets.rs` (commodities), `powerplay_provider.rs` (EliteHub GraphQL), `exobiology_provider.rs` (community data).
- `ai.rs` / `ai_tools.rs`: optional AI Search with bounded, read-only tools; proposals need the user's review.
- Each lookup checks its own consent. Responses are validated before use and cached with provenance (provider, source
  ID, retrieval time).

### Commands and errors

- Commands are registered in `desktop.rs`; `npm run types` regenerates `src/lib/generated/commands.ts`, so the front
  end can only call commands that exist.
- Every command fails with `AppError` (`error.rs`): a stable `ErrorCode` the front end and integrations may branch on,
  plus the message to show. Internal details (SQL, paths, stack traces) never cross the boundary. Technical failures
  are logged once at their handling boundary through `tracing` (`logging.rs`, daily files, seven kept).

## Front end (`src`)

React 19, TypeScript in strict mode, Vite, Tailwind, Zustand, TanStack Query. ESLint (typescript-eslint, react-hooks)
covers all of `src`, `tests` and `scripts`; non-null assertions are forbidden in production `src`.

- **Entry** (`main.tsx`). Loads settings from SQLite before the first render, then rehydrates the stores. The same
  bundle serves the main window and the overlay windows; `?view=` picks which (`surface-tracker`,
  `exobiology-tracker`, `notification-overlay`, `carrier-overlay`, `navigation-overlay`).
- **Shell and pages** (`App.tsx`). The sidebar and page switch; the `Page` union in `src/lib/types.ts` lists every
  page. Pages that expose tabs to integrations use `useRoutedTab` (`src/lib/routed-tab.ts`).
- **The boundary to Rust** (`src/lib/bridge.ts`). `command()` is the one way to call the backend (Tauri `invoke` on the
  desktop, `preview-backend.ts` in the browser); it turns failures into a typed `CommandError` (`command-error.ts`).
  `subscribe()` delivers snapshots. Components do not call `invoke` or `fetch` themselves: each feature has typed
  client functions in `src/lib` (for example `carrier-client.ts`, `surface-client.ts`) that validate what comes back.
- **Shared types.** Rust is the single source of truth: types derive `ts_rs::TS` and are generated into
  `src/lib/generated/` by `npm run types`. Never edit generated files or hand-mirror a Rust type in TypeScript.
  Records from outside sources read field by field use `SourceRow` (`src/lib/source-row.ts`); Spansh rows use
  `SpanshRow` (`src/lib/spansh.ts`). Closed sets use the helpers in `src/lib/closed-sets.ts`.
- **State.** Server state (provider lookups) goes through TanStack Query. Snapshot state comes from `subscribe()`.
  UI state lives in Zustand stores: the global `useApp` (`src/lib/store.ts`) plus per-feature workspaces
  (`explorer-workspace.ts`, `hge-workspace.ts`, `mining-console.ts`, `ships-studio.ts`, `system-workspace.ts`),
  persisted to SQLite through `settings-storage.ts`, not `localStorage`. `useApp` is being split one slice at a time
  when its feature is worked on; a new feature gets its own store rather than a new slice in `useApp`.
- **Logic vs view.** Pure domain logic lives in `src/lib/<feature>.ts` with a colocated `<feature>.test.ts`; hooks
  (`use-*.ts`) hold stateful logic; components in `src/components` (grouped by feature folder where a feature has
  several: `explorer/`, `powerplay/`, `studio/`, `system-search/`, `tactical-hud/`) render. Bundled reference data is
  `data/*.json`, read by both Rust (`reference_data.rs`) and the front end.

## Localization

`src/localization/terminology/` resolves game entity labels by canonical category
and identifier. `journal_terminology.rs` reads same-file language evidence for
accepted observations through the desktop bridge. The terminology registry
keeps its own version and provenance. [Game terminology](docs/localization/LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md)

`localization.rs` and `localization_desktop.rs` resolve the display and speech locale from SQLite preferences, OS language, and accepted journal header metadata. Every webview opens against the current revision via `src/localization/session.ts`. React uses bundled, typed i18next resources and standard Intl formatters. See the [localization architecture](docs/localization/LOCALIZATION_ARCHITECTURE.md).

## Elite Intel integration

The experimental SteamVR adapter consumes the same revisioned HUD scene. The native helper handles compositor discovery, tracking and spatial overlays while the Rust supervisor supplies the shared visibility gate. [Tactical HUD VR architecture](docs/tactical-hud/PHASE-7-IMPLEMENTATION.md)

FrameShift is a WebSocket client of Elite Intel's local server (`ws://127.0.0.1:7497`, loopback only, off by
default). Only the main window connects. FrameShift registers its pages, tabs and tools; Elite Intel's assistant then
calls narrow tools (open a page or tab, HGE search, saved builds and parts, saved routes and tracking, turn the
Tactical HUD on or off). The client is `src/lib/elite-intel.ts`; tools are wired in `hge-voice-search.ts`,
`ship-build-voice.ts`, `route-voice.ts` and `hud-voice.ts`. The
protocol, validation limits and error codes are in `docs/ELITE-INTEL.md`, which is the contract: change it together
with the code.

FrameShift sends page, HGE, ship-build, route and Tactical HUD tool results through Elite Intel. FrameShift announcements use local Supertonic. A separate local action console uses the existing HUD controller and module APIs without requiring a peer. [Phase 6 implementation](docs/tactical-hud/PHASE-6-IMPLEMENTATION.md)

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
