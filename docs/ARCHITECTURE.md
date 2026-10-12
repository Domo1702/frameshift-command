# FrameShift Command architecture

The Windows desktop is a Tauri 2 WebView with a React/TypeScript frontend. Rust owns game-file access, SQLite, watcher lifecycle, provider networking, and credentials. Production has no Node, Python, or server dependency. Browser preview is explicitly simulated and cannot access journals.

## Boundaries

1. `src-tauri/src/journal.rs`: read-only chronological ingestion, byte checkpoints, newline framing, directory notifications and rotation.
2. `state.rs`: deterministic event reducer, authoritative snapshots, commander/FID and live/legacy namespace separation.
3. `db.rs` and `migrations`: SQLite WAL, transactional event/state/checkpoint commits, unique source positions, durable preferences/builds/cache.
4. Frontend `catalog.ts` and `builder.ts`: versioned, deliberately bounded catalogs and deterministic calculations. Unknown values are never inferred as facts.
5. `providers.rs`: allowlisted EDSM and Spansh read-only searches, typed filters, bounded responses/radius, timeout, cache and separate opt-in.
6. Unified provenance: provider, source identifier, event/retrieval times and evidence. Historical observations are cached, lifetimes derive from original timestamps.
7. `ai.rs`/`ai_tools.rs`: optional Responses requests, credential manager, bounded read-only local/catalog/draft/cache tools and proposals requiring review. No audio or gameplay control.
8. React views consume snapshots and Tauri events. Zustand persists layout preferences; TanStack Query handles provider request lifecycle. UI timers only render signal countdowns, never fetch commander state.

## Ingestion and recovery

Journal files are sorted by filename, which includes chronological session date/time. A transaction commits accepted events, checkpoints and affected commander projections together. Source position is the identity: repeated identical legitimate collections at separate offsets must both count. Snapshot files are reconciled only after historical journal replay and only against a compatible active commander and newer timestamp. Malformed complete lines are recorded as diagnostics and advanced; incomplete lines remain uncommitted until a newline arrives. Truncated/replaced files restart ingestion; stored source hashes prevent double-application. New historical files trigger a deterministic replay of stored events in timestamp/source-position order rather than applying old deltas to current balances.

SQLite opens with `quick_check`; corrupt databases are not overwritten. Users can export a SQLite backup and move an unhealthy database aside for reimport. Event and error retention is local; no journal upload endpoints exist.

## Provider policy

Local-first defaults disable network enrichment. Separate consent allows system names to EDSM and reference names/search filters to Spansh. Commander history/inventory are never sent to galaxy providers. Spansh uses public read-only POST search endpoints, never saved-search writes. AI consent allows bounded requested records to OpenAI, including cached reports only for consented providers. API keys never enter SQLite or browser storage. No Inara account/EDDN submission is implemented.

## Sources checked 2026-10-11

- [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) and [Rust commands](https://v2.tauri.app/develop/calling-rust/)
- [Frontier journal manual v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf), used as a versioned baseline; new event fields are retained as raw JSON.
- [EDSM API](https://www.edsm.net/en/api-v1) and [system API](https://www.edsm.net/en/api-system-v1); documentation retrieval was restricted by EDSM (403), so live probes and explicit response validation are required.
- [Tailwind Vite setup](https://tailwindcss.com/docs/installation/using-vite), [shadcn Vite setup](https://ui.shadcn.com/docs/installation/vite)
- [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling), [requested default model](https://developers.openai.com/api/docs/models/gpt-6-luna)

The bundled EDCD/Coriolis snapshot contains 47 hulls, 970 module records and 137 material records. Its revision, retrieval date, and original data license are retained; see `DATA-SOURCES.md`. Coverage and engineering calculations are bounded, and unverified pre-engineered combinations are excluded from builder selection. The reference image is visual guidance; its example observations are not live game facts.
