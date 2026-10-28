# Scan updates and prior-discovery markers — Preview 14

## Scan processing

Live FSS/DSS updates previously serialized each Commander twice while persisting both the full projection and the profile table. Saving now encodes each Commander once and uses slices of the same JSON buffer for the two writes. Both tables, their transaction boundaries and the existing database format are retained. A regression verifies Unicode/quoted names round-trip and that an injected profile-write failure rolls back the projection, journal row, checkpoint and in-memory update together.

Companion-file reconciliation now copies the state only when an actual change needs applying. An unchanged Status/companion check no longer clones the exploration ledger. Partial-write, stale-file, profile attribution, Status invalidation and recovery rules remain intact. No new polling, deferred durability or storage migration was introduced.

A local read-only saved-state benchmark used a 41,942,555-byte projection. Before: three ingest samples of 594/557/559 ms, plus 291 ms for an unchanged companion check. After: 525/473/497 ms and less than 1 ms respectively. Combining the median ingest and unchanged check gives roughly 850 ms versus 500 ms. These are backend processing samples, not a guarantee of total game-to-screen latency. Snapshot generation, disk, journal write timing and rendering still contribute. No raw personal records are included in this report; the temporary input copy was removed after benchmarking.

To reproduce locally, set `FRAMESHIFT_BENCH_STATE` to an exported state JSON and run the ignored `db::tests::explorer_scan_latency_profile` release test. It runs against an in-memory database and does not change the input file or installed application.

## Discovery markers

- Eye: **Previously discovered** (`WasDiscovered: true`). The journal does not identify the original discoverer.
- Green sparkles: **Not previously discovered** when the scan was recorded (`WasDiscovered: false`). First-discovery credit is determined on sale.
- Question mark: **Prior discovery unknown**. A missing flag, unvisited waypoint, personal mapping state or first-footfall observation is not treated as proof of discovery status.

Markers appear beside Current System bodies, Findings group headers, full body rows/details and Exobiology route targets in both the overview and full planner. Selected Waypoint spells the status out. Imported route targets are matched only to observations within that system, accepting full or system-relative body names. A game NavRoute without a planet target supplies no planet-discovery status; the interface does not invent one.

The approved balanced layout, current-visit dashboard summary and smaller notifications from Preview 13 remain. Cartographic estimates retain their existing base-only calculation.

[Build/test receipt](explorer-scan-speed-verification.json) · [Native acceptance](explorer-scan-speed-native-verification.json) · [Route and body markers](screenshots/explorer-scan-speed/discovery-markers-1064x921.png) · [Native Findings](screenshots/explorer-scan-speed/native-six-candidates-1080x960.png).

Passed: TypeScript/Windows build, 512 frontend tests, 93 desktop Rust tests (two intentional ignores), 33 focused browser checks and 21 native workflows at eight window sizes. In the final packaged synthetic fixture, FSS-to-six-findings and DSS-to-narrowed-findings both measured 190 ms, including test polling. Restart, replay isolation, both trackers and automatic renderer recovery passed. These fixture timings are distinct from the large-state backend benchmark above; actual foreground gameplay latency was not measured.

Close Preview and install `.tools/preview/delivery/FrameShift Command Preview_0.10.2-preview.14_x64-setup.exe` over the existing combined Preview. It has not been installed automatically. The identity remains `com.frameshift.command.preview`, preserving its data. Master, public downloads and production updates remain unchanged. Return to stable by closing Preview and using the production shortcut.
