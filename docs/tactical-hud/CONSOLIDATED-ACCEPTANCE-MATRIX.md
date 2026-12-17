# Tactical HUD acceptance across Phases 0–8

This matrix distinguishes controlled evidence from live platform acceptance. The completion report records the exact candidate and release gates.

| Phase | Evidence | Pending or unsupported |
| --- | --- | --- |
| 0 · Renderer and layout | Windows native helper, independent panel transforms, Linux X11 helper and managed transport. Four demo scenes and saved layouts. [Phase 0](PHASE-0-COMPLETION-REPORT.md) | Representative game windows, monitor/DPI combinations, display modes and compositor coexistence. |
| 1 · Telemetry and notifications | Read-only journal checkpoints, replay exclusion, notification duration, priorities, deduplication and suppression fixtures. [Phase 1](PHASE-1-COMPLETION-REPORT.md) | Live game menus without a telemetry signal and listening on configured devices. |
| 2 · Mining | Prospector and refinery snapshots, distinct mined/cargo/sold counts, durable session and transaction history, and visibly estimated values. [Phase 2](PHASE-2-COMPLETION-REPORT.md) | A live laser/core trip and actual sale on Windows and Proton. |
| 3 · Exobiology | Ordered sample chain, actual Analyse requirement, context guards for coordinates, expedition reopen and import, and sale reconciliation fixtures. [Phase 3](PHASE-3-COMPLETION-REPORT.md) | Live sampling across latitude/longitude boundaries, real payouts and headset legibility. |
| 4 · Combat | Scan stages, stale-target cleanup, earned vs redeemed and estimated rewards, matching ledger and conservative mission counts. [Phase 4](PHASE-4-COMPLETION-REPORT.md) | Live multi-target and crew cases. Unsupported wing or cross-issuer estimates stay unavailable. |
| 5 · Adaptive HUD | Shared activity evidence, manual lock, defensive interruption and restoration, live/replay scoping, foreground/session gates and migrated defaults. [Phase 5](PHASE-5-COMPLETION-REPORT.md) | Longer live mixed sessions and any game menu without a supported signal. |
| 6 · Elite Intel | Loopback address validation, explicit consent, bounded transport, fixture registration and reconnect, and single-owner speech. [Phase 6](PHASE-6-COMPLETION-REPORT.md) | Physical microphone, speech device and matched adapter. New structured HUD commands stay local pending a peer contract. |
| 7 · SteamVR | Native adapters, both platform builds, mock transforms, scene match, tracking and dashboard gates. Windows packaged desktop fallback with inactive SteamVR. [Phase 7](PHASE-7-COMPLETION-REPORT.md) | Physical headset/compositor, named headsets, latency and comfort, Linux Proton PID/XWayland, simultaneous real voice and VR. Direct OpenXR is unsupported. |
| 8 · Hardening | Explicit native emergency latch, controlled Windows resumption/restart checks, safe diagnostic review, patched packages and quality-gate evidence. [Phase 8](PHASE-8-COMPLETION-REPORT.md) | Owner approval and all unclosed live acceptance listed above. |

## Visibility and environment

Browser previews provide simulated scenes. Windows D3D11/DirectComposition and Linux OpenGL/GLX/X11 have distinct platform checks. Headless X11 tests exercise transport and rendering without demonstrating Proton or Wayland. Native Wayland without XWayland, exclusive fullscreen and direct OpenXR are unsupported. SteamVR requires a verified game PID, a supported tracked context and a hidden runtime dashboard. If a batch of display requests arrives while emergency hide is latched, ordinary layout and gate messages cannot re-enable either output.

Game interfaces that consistently report a supported `GuiFocus` can be suppressed by the configured policy. Escape, pause or external-camera interfaces with missing or ambiguous telemetry need manual checks and accessible emergency hide. No physical headset family has earned a compatibility claim from a mock.

## Live acceptance checklist

- Windows borderless/windowed and Linux X11, then XWayland/Proton for any specifically advertised configuration. Test DPI changes, ultrawide, focus, minimisation, game restart, monitor changes, elevation and overlay coexistence.
- Exercise all three activity ledgers with live play. Compare values with the journal entries locally. Repeat one sequence with journal rotation and restart and verify that replay adds no duplicate accounting or alerts.
- Test Adaptive HUD with a manual lock, temporary combat assistance, docking, travel and return to the original activity. Test emergency hide during each mode, during a known menu and across renderer and adapter reconnect.
- Test full mixed activity with paired Elite Intel. Confirm opt-out, consent and one audible announcement per eligible event. Treat paired command support as separate acceptance.
- Record a baseline and repeat with the overlay in the same game and graphics conditions. Measure median and 1% low FPS, CPU, GPU and graphics memory. See the [physical VR acceptance procedure](PHASE-7-IMPLEMENTATION.md#physical-acceptance) for compositor, frame pacing and comfort.
