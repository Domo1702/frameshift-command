# Tactical HUD Phase 3 — Exobiology Intelligence

Open **Tactical HUD → Exobiology Intelligence** in FrameShift Command Preview. The inspector provides survey, catalogue, navigation, ledger, expedition, preferences and isolated replay views. Select **Exobiology** as the HUD mode. In **Visibility**, enable exterior on-foot display if desired and set SRV eligibility. The Layout editor retains the existing panel positions, scale, tilt, twist and enablement.

Phase 3 lives on the private `2.0.0` branch. It uses the approved original Exobiology backing plate, icons, geometry, palette and font resources. The production panels draw journal-derived readings. Demo previews retain their separate fixture presentation. [Layout and assets](MOCKUP-ARTWORK.md)

## Architecture and data

The existing journal watcher, committed Commander state and Explorer body index drive the new projection. The observer retains one current sample sequence and separate chain history, a Commander-specific organic ledger, audited reconciliation and expeditions. It runs after the authoritative Commander projection. Tauri keeps the existing revisioned HUD view and native transport. The Windows and Linux renderers consume the same compiled cards. The current surface estimate, readiness and history are available in the inspector even when the visibility gate hides the overlay.

The additive, defaulted `operations.exo_hud` state uses the existing SQLite transaction and replay boundary. On upgrade, completed Explorer records and actual sales seed the ledger. Older source history restores estimates and recorded proceeds where the sequence and attribution permit it. Live progress and safe coordinate association require fresh evidence. Older history lacked consistently verifiable positional provenance for this use. The migration preserves the existing Explorer data and settings. There are no new dependencies or external requests.

## Telemetry and capability matrix

| Reading | Evidence and classification | Limits |
| --- | --- | --- |
| Exact body | System address and body ID from the journal, resolved using Explorer | Status body name must resolve within the current system for geographic calculations. The IPC system address is a string to preserve identity. |
| Survey and physical conditions | Explorer projection of `Scan`, `FSSBodySignals`, `SAASignalsFound` and `SAAScanComplete` | Reported counts and genera do not identify a species. Radius is in metres. Scan temperature is in kelvin and surface gravity is converted from m/s² to g. |
| Species and variant | `ScanOrganic` identifiers and available localised fields | Missing species leaves the record unconfirmed. Catalogue names are lookup labels and cannot confirm the presence of a species. |
| Sample progression | `Log` starts a chain, the first `Sample` establishes the second stage, and `Analyse` records a completed analysis | The final Sample may supply a position pending analysis. Repeated Analyse events cannot add completed ledger entries. A Sample without a matching Log gives unknown progress. |
| Sample position | Recent exterior on-foot `Status.json` associated with a matching Commander, system, resolved body and position epoch | The source snapshot must precede or coincide with the journal event by up to four seconds. Missing coordinates and lookahead stay unavailable. Delayed ingestion may recover a source snapshot that meets the same checks. |
| Current geographic position and vitals | Recent same-body exterior on-foot, SRV or landed Status | The position freshness preference is independent of sample capture. Health, oxygen and suit temperature reflect observed fields when supplied. |
| Sample spacing and base value | Existing pinned EDDI factual table and cited licence | Unknown catalogue entries have unavailable reference values. The conditional additional 4× first-logged estimate appears separately when enabled. |
| Navigation | Spherical surface distance, initial bearing and projected clearance from all applicable sample locations | Calculated separation uses a configurable margin. Missing sample positions prevent clearance confirmation. Bearings and projected distances do not account for terrain, obstacles or organism locations. |
| Realised revenue | `SellOrganicData.BioData[].Value` and `Bonus`, with available system and market context | Unmatched lines and possible multiple origin bodies are unresolved. Only a unique eligible identity match closes a specific observed inventory entry. |
| Data after death | Journal `Died` and a retained audit entry | A death record alone leaves affected inventory uncertain. The inspector records manual reconciliation and keeps original discoveries and realised sales. |
| Expedition | User-controlled tracking and qualifying journal activity | Active time is elapsed time spent in the expedition's active state. A game shutdown interrupts tracking. Docking, menus, ship and system changes can occur during an expedition. |

[Frontier Player Journal v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf) · [Odyssey journal examples](https://elite-journal.readthedocs.io/en/latest/New%20in%20Odyssey.html) · [Exploration events](https://elite-journal.readthedocs.io/en/latest/Exploration.html) · [Status file](https://elite-journal.readthedocs.io/en/latest/Status%20File.html)

A read-only aggregate audit of 12 available local journal files found 86 complete matching chains. All used Log, Sample, Sample, Analyse. The final Sample preceded Analyse by 4–16 seconds. This is representative evidence, with additional sequences handled conservatively. Some records also carry `WasLogged`. The inspector displays that field as reported while bonus eligibility stays unresolved until a sale. No Commander names, locations or raw journal records were retained by the audit.

## Guidance and reconciliation

Navigation checks the nearest distance and every other applicable captured sample. The compass can use either north-up or heading-up. An estimated exit bearing is offered only when all required previous positions are known and the projected endpoint clears every recorded exclusion radius plus the margin. A waypoint is explicitly entered by the player or saved from their observed position. Waypoints belong to a Commander and planetary body and exist inside FrameShift.

Expeditions can be started, paused, resumed, renamed, marked awaiting sale, completed or exported. Reports distinguish current observed unsold estimates, historical discoveries, estimates without a catalogue price and actual recorded revenue. Data with unresolved sale or loss does not contribute to available inventory estimates. Current and archived expedition summaries remain independently inspectable.

## IPC and Elite Intel preparation

The revisioned `tactical-hud-production` snapshot contains a compact Exobiology projection with sampling, current survey, position, guidance, ledger totals and expedition state. `tactical_hud_exobiology` reads the live Commander inspector. `tactical_hud_exobiology_control` requires the current Commander scope before it can persist local user actions. `tactical_hud_exobiology_replay` runs isolated deterministic events and provides the fixture cursor limit. The current protocol and Smart HUD Visibility continue to control renderer presentation. [Overlay IPC](OVERLAY-IPC-PROTOCOL.md)

A future Elite Intel adapter can expose read-only queries for the current planet, sample progress, calculated separation, recorded ledger, actual sale totals and expedition summary. Responses should carry the Commander and body scope, observation times, evidence classification, unknown fields and uncertainty. Surface coordinates should require an explicit request. Expedition and reconciliation writes remain local application controls. Future VR can render the same compact projection without changing journal ingestion or effective visibility.

## Catalogue and licensing

The bundled `data/exobiology-reference.json` uses the project's existing independently represented EDDI identifiers, factual base rewards, and genus spacing. Its Apache-2.0 licence is already distributed in `data/licenses/EDDI-Apache-2.0.md`. The catalogue also displays available environmental reference associations from the existing Explorer conditions table. No new biological provider, artwork, proprietary game resources or dependencies are part of this phase. [Pinned EDDI reference](https://github.com/EDCD/EDDI/tree/d3b964ea7c8bb959ad6537f55b308f293a326905/DataDefinitions) · [Existing catalogue and provider notes](../exobiology-intelligence.md) · [HUD licensing](LICENSING.md)
