# Tactical HUD Phase 2 completion report

## Build and scope

Phase 2 adds Mining Intelligence to FrameShift Command Preview **0.12.4-preview.2**. Installer source `d0d0309` is part of the consolidated `2.0.0` branch. The Windows and Linux builds use the existing Preview identity and retain Tactical HUD Experimental status. [2.0.0 downloads](https://github.com/Domo1702/frameshift-command/tree/2.0.0) · [Phase 2 installer snapshot](https://github.com/Domo1702/frameshift-command/tree/2.0.0-hud-phase2)

The mining overlay uses reported scans, inventory snapshots and trip totals. The inspector includes configurable laser and core profiles, scan history and filters, cargo and limpet reconciliation, trip controls and history, separate production estimates and recorded sales, and JSON, CSV and text trip exports. Surface, subsurface and generic modes retain verified production and cargo readings. The native overlay still uses the Phase 0 position controls and Phase 1 presentation and visibility rules. [Implementation, sources and capability table](PHASE-2-IMPLEMENTATION.md)

## Windows verification

| Check | Result |
| --- | --- |
| Rust Preview library | 179 passed and two ignored |
| Native protocol | One passed |
| Focused HUD and operations frontend tests | 21 passed |
| Full frontend unit suite | 777 passed. The existing CombatShipArt geometry checksum assertion still fails. |
| Focused browser HUD regression | Four passed, including independent Mining advisory placement and side-panel rotation |
| Full browser regression | 259 passed on the first run. Two scenarios depend on the default local test port and passed on a serial rerun using that port. |
| Windows x64 NSIS bundle | Verified product version and confirmed that the application and HUD helper are present |
| Extracted installer payload | Passed helper self-test and the Windows desktop fixture |

The Windows fixture verified the production prospector recommendation, two distinct refinery records, inventory reconciliation through Cargo.json, the low-limpet notification, profile duplication and replay isolation. It also verified the Phase 1 notification queue, menu suppression and renderer restart. The standalone build observed a scan after 163 ms, with 0.206 ms of HUD reconciliation. The run from the extracted installer observed a scan after 214 ms with 0.302 ms of reconciliation while browser tests ran on the same PC. The fixture reports elapsed time from file append to test observation. Native acknowledgement was 61–63 ms, with a 47 MiB renderer working set in both samples.

## Linux verification

The Ubuntu 22.04 build passed 179 Rust tests with two ignored and one native CTest. The OpenGL/GLX/X11 renderer passed the managed protocol, rendering, visibility and watchdog checks under Xvfb with a compositor. The fixture sampled 37 ms to acknowledgement, 99 ms to hide reporting, 684 ms for its first drawn frame and an 85 MiB renderer working set. Package inspection found the executable HUD helper in the DEB, RPM and AppImage. The helper extracted from the AppImage passed its self-test. [Private build and test logs](https://github.com/Domo1702/frameshift-command/actions/runs/46384367905)

## Installers and checksums

The four internal packages are available from the [Phase 2 installer release](https://github.com/Domo1702/frameshift-command/releases/tag/2.0.0-hud-phase2). The Linux artifact archive and all three Linux package checksums match the build receipt.

| Installer | SHA-256 |
| --- | --- |
| Windows x64 EXE | `1844ed109b1ef722360f1356ab98da7c4efbb942ec7b2ec27f298bcbb7a1e64d` |
| Linux x86-64 DEB | `822a25702bf4ef423b061851d069a7f5637a9262fa06e417f9a1c06bb8ea4aed` |
| Linux x86-64 RPM | `0d8383cbc1a9d0a20af3797e953f8b17bd7d50c6c81cfe4fd4e20da985a1cfb8` |
| Linux x86-64 AppImage | `01a8d2b2e775614e76f80cbcd768a6dfdc8cf70a5abb6c9ecf8ce342dcdbc853` |

## Acceptance and limits

Real-game Windows and Linux Proton acceptance remains pending. It covers installation and removal, an actual mining trip and sale, journal lifecycle, menus and focus, and game and application restarts. The runtime uses the existing Windows and X11 composition paths. The inspector retains production history and current valuation context, with price history limited to observed sale records. HUD layouts are edited independently from mining profile rules. Phase 1 provides the shared notification history.

No dependency or artwork additions were needed. The journal path remains read-only. [HUD licensing inventory](LICENSING.md)
