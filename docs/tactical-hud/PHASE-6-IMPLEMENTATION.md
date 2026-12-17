# Tactical HUD Phase 6

## What works with the released Elite Intel adapter

Open **Settings → Integrations → Elite Intel**. Start Elite Intel on the same computer, enable the connection, and wait for **Connected**. The client uses the existing version 1 registration and loopback socket. “Open Tactical HUD settings in FrameShift” uses the existing page tool with `settings` and `tactical-hud`. FrameShift acknowledges after the requested Settings section commits.

Elite Intel speaks while it is connected: **Speak through Elite Intel** is on by default, and turning it off here gives FrameShift's own voice back. In **Settings → Tactical HUD → Notifications**, enable voice and select the categories you want spoken. Since FrameShift 2.0.0 every announcement, HUD alerts included, goes to Elite Intel through its speech lifecycle, which needs Elite Intel 2.0; with an older Elite Intel, such as `v-1.2.0002` below, FrameShift speaks with its own voice. **Test Elite Intel speech** sends a fixed test sentence. “Accepted” means Elite Intel queued it; Elite Intel then reports when each line has finished. [Speech protocol](../ELITE-INTEL.md#speech)

| Peer evidence | Page tools | Spoken HUD titles | New HUD actions |
| --- | --- | --- | --- |
| Public Elite Intel `v-1.2.0002`, source `4cb35cf0545f367c7c70a2037127e772a4767e84` | Version 1 pages and tabs | Version 1 `announce` and `announce_result` confirmed in source; no speech lifecycle, so FrameShift 2.0.0 speaks locally | No matching handler |
| Paired Integration Preview documented for earlier FrameShift versions | Earlier acceptance covers pages and tabs | Check the speech receipt per connection | No approved Phase 6 contract located |
| Chatter-only or incompatible peer | Registration fails or times out | Unavailable | Unavailable |

Version 1 registration does not report a peer app version or a pairing token. Elite Intel 2.0 adds one feature flag, `speechLifecycle`, to the acknowledgement. FrameShift displays observed registration readiness separately from the result of a speech test. The public release also has internal Java query and command annotations, locale aliases, a vocalisation event and HUD and memory data-source interfaces. Those are built-in Java extension points. The documented Custom Commands builder is a macro system. [Exact public release](https://github.com/SudoKrondor/EliteIntel/releases/tag/v-1.2.0002) · [Pinned adapter](https://github.com/SudoKrondor/EliteIntel/blob/4cb35cf0545f367c7c70a2037127e772a4767e84/app/src/main/java/elite/intel/integration/FrameShiftLink.java) · [Pinned developer documentation](https://github.com/SudoKrondor/EliteIntel/blob/4cb35cf0545f367c7c70a2037127e772a4767e84/DEVELOPERS.md) · [Custom commands](https://www.elite-intel.org/Custom-Commands.html)

The original `elite-intel-integration` and route integration are ancestors of private `2.0.0`. Phase 6 uses that branch and the combined Preview identity. The separately named Technical Proposal was unavailable. The Tactical HUD architecture, original references, Phase 0–5 verification and checked-in Elite Intel contract establish the baseline. [Baseline report](PHASE-5-COMPLETION-REPORT.md) · [Existing adapter](../ELITE-INTEL.md)

## Local Tactical HUD action console

The console under **Settings → Integrations → Elite Intel** runs against FrameShift itself. Select an action to see its argument example. For a setting or session change, confirm locally, then run it. The confirmation resets when the request changes. No speech or WebSocket is needed for the console.

| Action | Result or effect |
| --- | --- |
| `overlay.status` | Requested, temporary and effective mode, native visibility and reason, emergency state, presentation revision |
| `adaptive.status` | Current and pending activity, confidence, effective mode, Hybrid state and resolver explanation |
| `mining.status` | Recorded limpets, cargo, refinement, current prospect advice and labelled estimated value |
| `exobiology.status` | Known species and sample chain, approximate separation and heading, inventory value estimate |
| `combat.status` | Fresh target type and legal status, observed hull/shields, mission estimate and pending reward estimate |
| `overlay.selectMode`, `overlay.temporaryMode`, `overlay.hide` | Existing Adaptive selection, temporary override or emergency hide |
| `overlay.opacity`, `layout.panel` | Validated appearance and per-panel scale/visibility, including relative scale |
| `notifications.category` | Existing category enablement |
| `sessions.change` | Start, pause, resume or complete a Mining or Exobiology session. Combat supports start and complete through Operations. |

Reads require live production evidence for gameplay intelligence. Unknown or old readings are absent or explicitly null. Estimates stay labelled. Commands reuse existing validation, session scope, layout limits and Smart HUD Visibility. The console does not offer emergency resume. The action registry is tested without registering new wire commands. It has no shell, game input, file or arbitrary query operation.

## Speech, permissions and privacy

- The HUD notification engine applies live context, category, severity, suppression and repeat controls first. It hands alert titles to FrameShift's speech scheduler, which sends each line to Elite Intel through a targeted main-window event while Elite Intel is ready, and otherwise speaks it locally under the Voice Announcements settings. Nothing in this event carries journal events, Commander IDs, coordinates, prompts or raw game messages.
- FrameShift hands Elite Intel one line at a time and sends the next only when Elite Intel reports the current one finished, which keeps it within the peer's rate limit. The client accepts reports only for lines it sent on the current connection. A line unfinished when the connection drops is recorded as cancelled and never replayed; a line that never reached Elite Intel is spoken locally. There is no reconnect backlog.
- HUD speech follows the existing visibility gate. A hidden warning can be found in notice history when enabled. Elite Intel's own unrelated speech and overlay remain under its control.
- The existing loopback peer connection and version 1 envelope are reused. The public peer's supported WebView origin rules are not current-user authentication. Phase 6 adds no listener and leaves HUD mutation, session control and intelligence replies outside that socket. Existing page and tool behavior follows the paired contract.
- Preferences add one boolean under `elite_intel_integration_v1` (`hudSpeech`, now the **Speak through Elite Intel** switch, on unless saved as `false`). Phase 6 introduced no new table, dependency, microphone service, speech engine, executable configuration, game-process operation or cloud request. FrameShift 2.0.0 separately replaced the local neural voices with Supertonic 3 ([local voices](../local-ai-voices.md)). FrameShift ships its own binaries and existing notices. The pinned public Elite Intel repository reports MIT, with separate third-party licensing for its constituents. [Pinned license](https://github.com/SudoKrondor/EliteIntel/blob/4cb35cf0545f367c7c70a2037127e772a4767e84/LICENSE) · [FrameShift licensing](LICENSING.md)

## Acceptance boundary

A matched Elite Intel adapter and its approved pairing and capability contract are required for natural-language HUD commands, live intelligence answers, conversational follow-ups and spoken session controls. The local console exercises FrameShift's side; it is not proof of those paired workflows. Native gameplay, microphone recognition, cloud/local model routing, audible playback and compositor coexistence require manual testing on Windows and Linux/Proton. Advanced layout presets and undo, speech while visibility is suppressed, cross-assistant announcement deduplication and a VR adapter are outside the current verified scope. See the [completion report](PHASE-6-COMPLETION-REPORT.md) for package and fixture results.
