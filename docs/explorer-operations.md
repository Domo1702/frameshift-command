# Explorer & Exobiology Operations

Private development from stable v0.9.0 / de5c770. Branch: `codex/explorer-exobiology-operations`. Production identity, updater configuration and original artwork are preserved. No public release or master merge is authorized for this work.

## Architecture and source audit

The existing journal watcher, SQLite deduplication/checkpoints, Commander reducer and companion-file reconciliation remain the only ingestion pipeline. Explorer extends the Commander projection; body observations extend `surface_bodies`, also consumed by System Search and Materials. No second body catalogue or raw journal store is introduced. A versioned, targeted upgrade reconstructs only Explorer/shared body metadata from retained events; balances, inventories, layouts and checkpoints are not replayed into current user state.

Routes use address-first matching and record individual arrivals. Moving past a waypoint never establishes a visit to skipped systems. CSV imports and local destinations are separate from the game's route. All interaction with game files is read-only.

## External sources and licensing

- Frontier [Player Journal manual v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf): event schemas, optional fields, ScanOrganic transitions, sales and NavRoute/Clear. Implementation is original. Older and newer optional fields are tolerated.
- OD Explorer: public repository landing page inspected for the requested capability boundary only. No source, algorithms, tables, assets or executable incorporated.
- Biological base values and genus diversity distances: factual subset of [EDCD/EDDI OrganicSpecies.cs and OrganicGenus.cs](https://github.com/EDCD/EDDI/tree/develop/DataDefinitions), Apache-2.0. The bundled derived factual table identifies its revision and retains the license in `data/licenses/EDDI-Apache-2.0.md`. EDDI's legacy prediction conditions are explicitly excluded because the upstream file describes them as obsolete. No discovery bonus is inferred.
- Existing project artwork is reused unchanged as thematic illustration, never labelled as a terrain map, photographed organism or actual surface.

Prediction models are versioned. Journal-confirmed genus is distinct from identified species; missing conditions produce Unknown. No numerical probability, first-footfall chance or global Codex completion is inferred. Regional completion requires a separately licensed boundaries dataset and remains unavailable.

## Acceptance

Validation, preview instructions, screenshots and known limitations will be recorded here after implementation. Preview storage and WebView identity must be isolated; production update installation is disabled.
