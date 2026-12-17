# Tactical HUD Phase 4 completion report

## Scope and baseline

Combat Intelligence extends FrameShift Command Preview on the private `2.0.0` branch. The Windows and Linux packages use the existing Preview identity and app version `1.0.1-preview.4`, built from `f134c5f`. The branch also contains the previous journal timing and experimental XWayland updates. The baseline at `03f00cb` passed type checking and 4,480 frontend unit tests. Its four internal installers and platform checks were verified before this work.

The Phase 0–3 reports showed working native rendering and visibility with controlled fixtures, mostly headless Linux verification, and outstanding in-game acceptance. The separately named technical proposal was unavailable in the workspace and supplied attachments. The repository architecture, original Combat mockup and the existing Phase 0–3 reports supplied the applicable design and implementation evidence. [Phase 0](PHASE-0-COMPLETION-REPORT.md) · [Phase 1](PHASE-1-COMPLETION-REPORT.md) · [Phase 2](PHASE-2-COMPLETION-REPORT.md) · [Phase 3](PHASE-3-COMPLETION-REPORT.md)

## Implementation and evidence

| Area | Status and evidence |
| --- | --- |
| Target intelligence and freshness | **Implemented and verified.** Four decoded scan stages, modern and historical subsystem spellings, per-observation source ID and time, legal status, reported target bounty, scan age, configurable stale presentation, lock and context invalidation. Tests include same-type and same-name isolation and the corrected Windows game clock. |
| Defence, pips and advisories | **Implemented and verified in controlled cases.** Shared shield and hull evidence, explicit last-reported hull, separate fighter hull, validated half-pips, Status flags and fire group, dedicated attack, interdiction and fighter outcome wording, hull threshold, mission expiry window, and shared warning priority and cooldown. Real transitions still require gameplay acceptance. |
| Ship loadout, wing and fighter | **Implemented and awaiting manual verification.** The current recorded ship and fitted modules come from the existing Ship store. Crew context and fighter observations are separate. The HUD uses reported wing context and does not infer wing action or individual contributions. Detailed modeled shield strength and live consumable estimates are unsupported. |
| Bounties, bonds and redemptions | **Implemented and verified.** Earned and net received totals are independent. Same-source deduplication, multi-faction and partial matching, ambiguous or brokered redemptions, and death uncertainty are covered by fixtures. Confirmed loss and exact retained vouchers remain unavailable. |
| Combat missions and estimation | **Implemented conservatively and verified.** Lifecycle from the existing mission store, expiry, isolated solo estimates, manual count audit and no estimate-based completion. The observed journals omit requirements for some massacre missions. Cross-issuer and shared-wing stacking remain deferred pending verified current game rules. |
| Combat sessions, profitability and history | **Implemented and verified for recorded evidence.** Reuses Operations session continuity and controls, shows historical summaries, recent reported events, observed costs and net cash flow, and exports ledger and sessions. Full engagement grouping, richer historical charts and unrecorded costs are partial. |
| Profiles and compact visual design | **Implemented and verified.** Commander-scoped saved names and defaults, layout/panel controls, defensive and activity profiles, exact existing fonts and artwork, responsive inspector and case-specific panels. Standalone combat profile import/export is deferred. |
| Visibility, notifications, IPC and replay | **Implemented and verified in controlled fixtures.** Existing gate and native helper protocol are shared. Synthetic journals cover menu suppression and restoration, ledger processing and recovery. Replay uses a separate in-memory projection. Live gameplay coverage across all window modes is pending. |
| Elite Intel and VR | **Deferred.** The documented read-only projection is available for future designs. The existing Elite Intel contract, native renderer geometry and public stable updater are preserved. No new voiced combat control or VR rendering was enabled. |

[Implementation guide and combat capability matrix](PHASE-4-IMPLEMENTATION.md) · [Shared telemetry matrix](TELEMETRY-CAPABILITY-MATRIX.md) · [IPC protocol](OVERLAY-IPC-PROTOCOL.md)

## Code and stored data

New Rust files are `combat_intel.rs`, `combat_rewards.rs` and `combat_intel_tests.rs`. The new inspector is `CombatIntelligence.tsx` with generated Rust bindings. Changes to `hud_telemetry.rs`, `alert_rules.rs`, `operations.rs`, `db.rs`, `snapshot_stream.rs`, the Tactical HUD bridge, scene composer, settings and replay reuse the established service boundaries. The production overlay uses the shared panel artwork and native rendering pipeline. There are no changes to native renderer source, third-party dependencies, asset licences or network providers.

SQLite retains the same tables. The Operations projection version now backfills only the added Combat Intelligence state on v2 databases. It preserves existing preferences and history and carries local corrections and named profiles across historical replay. The project still makes no reads of game process memory or writes to game input or journal files. [Licensing](LICENSING.md)

## Verification

- **Frontend** — TypeScript and ESLint passed. All 4,481 unit tests passed. All 264 Windows browser tests passed, including the six HUD tests, the 560 px Combat workspace and prior Mining and Exobiology regressions.
- **Windows** — 381 Rust tests passed with 12 existing ignored checks. Clippy and the native CTest passed. The NSIS payload contained the app, HUD helper and licence files. The extracted app verified a stage-3 snapshot, a same-type replacement, unlock, own/fighter damage separation, separate rewards and redemptions, and the controlled Phase 1–3 and visibility workflows. An additional packaged check verified saved profile restore, manual mission count reconciliation and replay isolation.
- **Windows fixture measurements** — 133.2 ms from a journal append to observed queue state, 0.152 ms in HUD processing, 9.15 ms for the first native frame, 92.65 ms to renderer acknowledgement, and a 48 MiB renderer working set. These are individual controlled samples. [Combat ledger with synthetic journal data](screenshots/phase-4-combat-ledger.png)
- **Linux** — Ubuntu 22.04 passed 382 Rust tests with 13 ignored, one native CTest and the managed X11 helper under a headless compositor. All three packages contained the executable HUD helper and the extracted AppImage helper passed its self-test. Acknowledgement was 43.27 ms, the hide report 97.65 ms, and the renderer used 85 MiB. The cold first-frame sample was 466.13 ms. The suggested sub-100 ms overlay update target still needs representative gameplay measurement. [Linux build and logs](https://github.com/Domo1702/frameshift-command/actions/runs/46910575204)
- **GitHub checks** — The frontend, browser, Rust and generated-binding checks passed, as did the separate Windows workflow. [Branch checks](https://github.com/Domo1702/frameshift-command/actions/runs/46910577965) · [Windows checks](https://github.com/Domo1702/frameshift-command/actions/runs/46910577982)

## Internal packages

Windows x64 NSIS, Debian/Ubuntu x86-64, RPM x86-64 and AppImage were built from the same commit. The installer digests in the private prerelease match the local copies in `.tools/preview/delivery/Tactical-HUD-Phase-4`. No public release was published. [Phase 4 private downloads](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase4)

## Remaining gameplay acceptance

Run the documented live Windows and Linux Proton cases with actual target scan progression, shield and fighter transitions, bounty and conflict-zone redemptions, shared missions, and menu and session recovery. Verify XWayland separately on the actual compositor. Confirm performance and visibility while the game is active. Phase 5 remains outside this implementation. Its future design can build on explicit source, freshness, and suppression evidence after these cases are verified. [Gameplay checklist](PHASE-4-IMPLEMENTATION.md#gameplay-acceptance)
