# Tactical HUD Phase 6 completion report

Phase 6 integrates Tactical HUD page navigation and opt-in HUD alert speech with the existing Elite Intel protocol. FrameShift Preview also includes a local console for structured HUD, intelligence and session actions. The published Elite Intel adapter lacks the handlers and pairing contract for those additional voice commands, so their end-to-end acceptance remains blocked. [Private 2.0.0 branch](https://github.com/Domo1702/frameshift-command/tree/2.0.0) · [Compatibility and setup](PHASE-6-IMPLEMENTATION.md)

## Baseline and compatibility

Private `2.0.0` was clean and synchronized at `d7db632`. The original Elite Intel branch and the saved-route extension are both ancestors. The Phase 0–5 implementation reports establish the shared native renderer, existing notification and voice gates, independent module sessions, layout profiles and Adaptive HUD state. Baseline Vitest passed 4,481 tests. Windows Rust passed 396 with 12 ignored. The separately named Technical Proposal was unavailable. [Phase 5 completion and earlier implementation references](PHASE-5-COMPLETION-REPORT.md)

The public adapter audited was Elite Intel `v-1.2.0002`, commit `4cb35cf0545f367c7c70a2037127e772a4767e84`. Its source implements version 1 registration, page/tab opening and optional literal speech requests. It has no new HUD action handler or pairing handshake. The earlier paired build was documented by capability and its origin compatibility. Protocol 1 cannot report the installed peer version. The current public source also has internal registered Java handlers, localized aliases, event-based vocalisation and HUD and memory data-source interfaces. Its macro editor is designed for keyboard actions. [Pinned release](https://github.com/SudoKrondor/EliteIntel/releases/tag/v-1.2.0002) · [Pinned adapter source](https://github.com/SudoKrondor/EliteIntel/blob/4cb35cf0545f367c7c70a2037127e772a4767e84/app/src/main/java/elite/intel/integration/FrameShiftLink.java)

## Functionality and status

| Area | Status |
| --- | --- |
| Local transport, registration and recovery | Implemented and verified against the version 1 fixture. Existing loopback address, registration acknowledgement, timeout, reconnect and page request cache apply. Registration and speech compatibility are reported separately. |
| Tactical HUD page navigation | Implemented and verified over the existing page tool. The assistant can request `settings` with `tactical-hud`. FrameShift replies after section selection commits. |
| Voice commands and permissions | HUD mode, temporary mode, layout visibility/scale, opacity, notification categories and scoped session actions are implemented in the local console. Explicit confirmation in FrameShift protects each write. Voice registration of those actions and authenticated pairing are blocked on the matched peer contract. |
| Overlay, Adaptive HUD and emergency protection | Local actions use the existing resolver, saved preferences, native visibility and emergency gate. The structured result reports requested/effective mode, observed visibility, reason and revision. Emergency hide is available, and resuming it requires the existing FrameShift control. |
| Mining, Exobiology and Combat intelligence | Local summaries use existing production readings, session data and freshness handling. Missing values are null and estimates are labelled. Live paired answers and conversational follow-ups are blocked. |
| Activity sessions | Local operation-specific control reuses live Commander scope and the existing module APIs. Mining and Exobiology support start, pause, resume and complete. Combat uses Start and Stop. |
| Spoken HUD notifications | Implemented and verified against the pinned wire contract and fixtures. FrameShift uses a single route per notice, a bounded receipt window, and rate-limited priority ordering. Fresh eligible alerts go through the selected owner. Queue acceptance is distinct from audible completion. |
| Settings and diagnostics | Implemented and verified with automated fixtures. The existing Elite Intel settings show protocol and connection status, a fixed speech test and a local action console. There is no transcript capture or raw payload export. Connection options and speech consent are persistent. |
| Adaptive layout and voice personalization | Partial. Local relative panel scaling and panel visibility are available. Voice layout profiles, undo, per-voice permissions, alternate hidden-overlay speech and cross-assistant intent deduplication are deferred. |
| Coexistence and VR | Live Windows and Linux/Proton behavior and Elite Intel's native HUD coexistence await manual verification. VR rendering and a VR adapter are deferred. |

## Architecture and data boundaries

- `src/lib/elite-intel.ts` reuses protocol 1 and adds correlated `announce_result` handling plus a bounded per-client speech history. `src/components/Settings.tsx` contributes the new routed section. `src/components/EliteIntelIntegration.tsx` lets the user opt in and try the fixed test announcement. The main window owns the only connection.
- `src/lib/tactical-hud/intelligence-actions.ts` and `IntelligenceConsole.tsx` expose the FrameShift-side command catalogue and results. The console sends actions through existing desktop APIs for settings, visibility, intelligence readings and session control. It does not register new socket tools.
- `src-tauri/src/voice.rs` chooses the speech owner after the established HUD gates and current live context checks. Titles are generated by the existing notification engine. The socket receives no journal content, location, Commander identity or speech transcript from the new feature. Disconnection, expiry and unknown delivery do not produce a replay backlog.
- The existing `elite_intel_integration_v1` preference gains one opt-in boolean. There are no new tables, dependencies, cloud calls, game commands, packaged Elite Intel binaries or reused upstream artwork/code. The pinned project license is MIT. Its dependencies have their own licensing. [FrameShift licensing](LICENSING.md) · [Elite Intel license](https://github.com/SudoKrondor/EliteIntel/blob/4cb35cf0545f367c7c70a2037127e772a4767e84/LICENSE)

## Verification

- TypeScript, ESLint and Rust formatting passed. Windows Clippy and 396 Rust tests passed, with 12 ignored. Vitest passed 4,487 tests across 119 files. The full browser suite passed all 266 tests on a fresh development server, including the 560-pixel integration and confirmation checks. An interrupted browser run observed development reloads while packaging rewrote frontend output. The isolated rerun passed. The private source CI also passed. [Private source checks](https://github.com/Domo1702/frameshift-command/actions/runs/46970849594)
- The packaged Windows helper passed its native protocol check, and inspection confirmed the app, helper and licence notices were present in NSIS. The isolated WebView2 checks passed journal-based Mining, Exobiology and Combat, Adaptive interruption and restore, native suppression and process cleanup.
- A separate packaged Windows fixture verified the registered reply path on the existing local protocol, saved speech consent, the test speech receipt, exactly one live synthetic attack announcement, the local Combat summary and the new Tactical HUD destination. The fixture uses a fresh combat alert to avoid the expected deduplication of a previously reported shield state.
- One local Windows sample observed 83.8 ms from synthetic journal append to receipt of the speech request by the fixture server, with an 80 ms observation poll. Native overlay samples reported 6.0–7.2 ms frames, 59–92 ms frame acknowledgements and 47–49 MiB for the helper. Audible output latency and live game performance remain to be measured.
- The corrected Linux job passed 397 Rust tests with 13 ignored, the native protocol test, headless X11 and inspection of all three packages. In one native transport sample, acknowledgement took 43.3 ms and the hide report took 92.8 ms. The frame sample was 43.6 ms and the helper used 87 MiB. [Private Linux verification run](https://github.com/Domo1702/frameshift-command/actions/runs/46970847748)

[Packaged Windows integration settings with a successful test receipt](screenshots/phase-6-elite-intel-connected.png). This capture used the synthetic local peer and isolated journal.

## Private installers

The four installers use FrameShift Command Preview `1.0.1-preview.6` and source commit `d9d9880da3de97c0562802ee96cc575e6bc00e28`. The README on private `2.0.0` links to the Windows EXE and Linux DEB, RPM and AppImage. The release includes the package hashes. Local copies and receipts are in `.tools/preview/delivery/Tactical-HUD-Phase-6/`. [Private Phase 6 installers](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase6)

## Remaining acceptance

A matched adapter needs an agreed, trusted pairing, capability advertisement, a mapped allowlist and acknowledgement and error handling before offering the local actions as voice commands. Verify the supported speech route with an actual Elite Intel process and microphone. Then run the live Mining, Exobiology, Combat, hidden-menu, emergency and reconnect scenarios on Windows and Linux Proton. Confirm actual audible ownership, interruption and native overlay stacking on representative systems. FrameShift-side fixtures validate state, package transport and queue acceptance. They do not measure conversational accuracy or gameplay frame impact. [Testing guide](TESTING-GUIDE.md)
