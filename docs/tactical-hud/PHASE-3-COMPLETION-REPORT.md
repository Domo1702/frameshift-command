# Tactical HUD Phase 3 completion report

## Summary and baseline

The private `2.0.0` branch adds Exobiology Intelligence to the shared FrameShift Command Preview. The Windows and Linux packages use the existing Preview identity and app version `1.0.1-preview.2`. Build source is `8482ca1`. Phase 0 layout and native rendering, Phase 1 production telemetry and notifications, Phase 2 Mining Intelligence and the merged Elite Intel work remain part of the application.

The baseline Preview build passed. Before Phase 3, 798 frontend tests and 184 Windows Rust tests passed, with two Rust tests ignored. Prior reports record controlled native overlays and Linux packaging. Real gameplay acceptance previously remained open. [Phase 0 report](PHASE-0-COMPLETION-REPORT.md) · [Phase 1 report](PHASE-1-COMPLETION-REPORT.md) · [Phase 2 report](PHASE-2-COMPLETION-REPORT.md)

The separately named technical proposal was unavailable in the workspace. The implementation uses the repository architecture and IPC documentation and the approved Exobiology reference. [Architecture](ARCHITECTURE.md) · [Native protocol](OVERLAY-IPC-PROTOCOL.md)

## Implementation and evidence

| Area | Status | Evidence or scope |
| --- | --- | --- |
| Planetary survey and catalogue | Implemented and verified in journal fixtures | Uses the existing Explorer body index and licensed identifiers, values and spacing. Reported signals, genera, species, variant, mapping and available environment have separate fields. Catalogue associations come from the existing reference rules. |
| Sampling state, position capture and history | Implemented and verified in fixtures and journal audit | Audit found 86 complete Log, Sample, Sample, Analyse sequences. Final Sample may hold a coordinate pending Analyse. Duplicate or partial chains never fabricate a completed analysis. Exterior, Commander and exact body context protect position capture. |
| Separation and navigation | Implemented and verified in geometric and journal fixtures | Antimeridian, poles, initial bearing, nearest of every applicable sample and missing evidence handling have automated coverage. The inspector compass and local waypoints use the same spherical model. |
| Ledger, bonuses and Vista Genomics | Implemented and verified in fixtures | Separate estimated base, conditional bonus, recorded base and recorded bonuses. Unique matches close entries. Ambiguous data and death remain unresolved until reconciliation. Actual proceeds remain recorded even when the origin is unknown. |
| Expeditions and history | Implemented and verified in fixtures | Commander-scoped persistent controls, survey counts, analysed samples, elapsed and tracked time, sale attribution, scoped estimates and JSON, CSV and text export. |
| HUD layout and visibility | Implemented, awaiting gameplay acceptance | Existing geometry and artwork underpin Sample Tracking, Surface Survey and the compact footer. Native visibility continues to suppress menus. Existing layout profiles are retained. On-foot and SRV eligibility can be set independently. |
| Notifications and replay | Implemented, awaiting gameplay acceptance | Shared notification engine carries sample progression, analysis, separation, expedition and Vista transitions. Four isolated replay sets cover sampling, loss, sales and incomplete chains. |
| Elite Intel and VR | Preparation documented | Read-only query and privacy contract with revisioned compact data. The existing Elite Intel integration and native transport remain in service. |
| Unsupported telemetry | Unsupported | Live organism positions, terrain-following route distances and confirmed first-footfall entitlement have no supported inputs in this edition. |
| Remaining Phase 3 acceptance | Pending or partial | Real Windows and Proton acceptance requires a game session. Full variant-specific environmental modelling, additional condition-only presets and independent historical value charts are outside the verified implementation. |

[Implementation, licensing, telemetry and IPC](PHASE-3-IMPLEMENTATION.md)

## Source changes

- Added `hud_exobiology.rs`, the shared frontend Exobiology view types, the Exobiology Intelligence inspector and the implementation and completion documentation.
- Extended the Commander projection and backward-compatible database hydration, the HUD production adapter, native eligibility, the desktop IPC bridge, the existing Settings tabs and the live scene.
- Added deterministic Rust and frontend regression cases and extended the Windows app fixture. The biological reference, native renderers and existing package workflow are reused. The new state is additive in the existing SQLite projection. No new dependency or database table was required.

## Windows and frontend verification

The full frontend unit suite passed 799 tests. The full browser suite passed 261 tests before the inspector spacing refinement. The final layout passed eight focused Tactical HUD and Elite Intel checks and a separate Exobiology catalogue overflow check at 1064 px and 560 px. The Windows Rust suite passed 192 tests with two ignored after adding delayed Status capture and migration checks. The new Rust cases also exercise partial records, ordered final Sample and Analyse handling, antimeridian and polar geography, repeated observations, uncertain sales, loss and persistent Commander isolation.

The Windows Rust suite without default features passed 183 tests with one ignored. The native protocol CTest passed.

The Windows NSIS payload contained the app, native HUD executable and bundled EDDI licence. Its extracted app passed the controlled production journal fixture for the earlier notification and mining paths and the Phase 3 sampling, positions, on-foot eligibility, map suppression and sale path. The sampled append-to-observation time for a Phase 3 journal record was 163 ms, of which 0.456 ms was HUD processing. The native renderer sampled 7.8 ms for the first frame, 61 ms for acknowledgement and a 48 MiB working set. These are individual controlled samples. [Exobiology inspector with synthetic journal observations](screenshots/phase-3-navigation.png)

## Linux verification

The Ubuntu 22.04 build passed 191 Rust tests with two ignored and one native protocol CTest. The X11 OpenGL/GLX helper passed managed rendering, hide and watchdog checks under Xvfb with a compositor. It sampled 36 ms for acknowledgement, 93 ms to report hiding, 46 ms for its first drawn frame and an 87 MiB working set. These are headless fixture results. The build inspected the DEB, RPM and AppImage for the executable native helper and ran the helper self-test from the extracted AppImage. [Private Linux build](https://github.com/Domo1702/frameshift-command/actions/runs/46523588688)

## Internal packages

The download table on `2.0.0` lists the Windows x64 EXE and Linux x86-64 DEB, RPM and AppImage in the Phase 3 private prerelease. SHA-256 checksums are in the release notes. The combined phase retains the Phase 0 layout and the earlier notification and mining paths. [Phase 3 installers](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase3)

The packages are pinned to `8482ca1`. The Elite Intel saved-route changes landed on `2.0.0` after this build started and remain on the branch.

## Remaining gameplay acceptance

Validate current game sessions on Windows and Linux Proton. Include on-foot and SRV visibility, journal and Status timing, an actual complete chain and return to existing sample positions, a body change and menu suppression, an expedition restart and a Vista Genomics sale. Use observed capability and source freshness to carry forward the evidence model into a separately approved Phase 4. No Combat Intelligence work is part of Phase 3.
