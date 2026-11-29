# Architecture and telemetry contracts

| Layer | Responsibility |
| --- | --- |
| Settings and preview | React controls, shared artwork painter, original WebP backgrounds and pointer/keyboard editing |
| Shared presentation | Versioned preferences, bounded per-activity geometry, resolved text and colour, notice priority and expiry, deterministic fixtures |
| FrameShift desktop | Rust supervisor and SQLite preferences, existing read-only journal watcher, independent live visibility gate and emergency latch |
| C++20 helper | Bounded local IPC parser, fail-closed watchdog, renderer diagnostics and platform interface |
| Platform backends | Window discovery, input transparency, pixel geometry, emergency shortcut and composition |

The browser and native helper use the same HUD artwork. The application renders licensed fonts, mockup sprites and dynamic readings into transparent tiles. The preview displays those tiles and the helper composites their premultiplied BGRA pixels with normalized placement and expiry. Browser cockpit scene plates stay in the application. [Mockup artwork](MOCKUP-ARTWORK.md)

Fixture events have a monotonic sequence, timestamp, type and optional validated argument. Missing, malformed, duplicate and out-of-order input is rejected. Scenarios apply a fixed sequence at a caller-supplied timestamp. Notice history is session-local and bounded to 40 entries.

The live visibility input uses Status.json witness fields, a journal lifecycle timestamp and desktop window state. Commander identity, journal folders and event bodies stay in the host. Panel values come from the simulation reducer. [Frontier Player Journal v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf)

| Fixture | Future source candidates |
| --- | --- |
| Mining | ProspectedAsteroid, MiningRefined, Cargo.json, Loadout and AsteroidCracked |
| Exobiology | ScanOrganic, Scan, SAASignalsFound, FSSBodySignals, Status.json and a vetted species reference |
| Combat | ShipTargeted, HullDamage, Bounty, Status.json and mission events |
| Notifications | Documented Journal and Status fields for each class |

## Elite Intel and VR

An Elite Intel adapter could submit the same validated requested-mode, layout, theme and emergency actions as Settings. The Rust gate owns effective visibility. The current integration describes acknowledged local WebSocket registration and a narrow page-opening tool. Future commands need an agreed extension contract. [Existing Elite Intel integration](../ELITE-INTEL.md)

A future VR backend can draw the same presentation through a separate compositor adapter. Headset acceptance needs font tests, depth and angular bounds, tracking-space profiles, SteamVR dashboard suppression and teardown verification. Desktop window tracking and coordinates are specific to the desktop adapter. [Valve OpenVR IVROverlay](https://github.com/ValveSoftware/openvr/wiki/IVROverlay_Overview)
