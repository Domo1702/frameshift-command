# HGE operations implementation and preservation audit

Baseline: `4c269f6` on `codex/system-search-intelligence-redesign`; new local branch `codex/hge-finder-operations-preview`. Reference: approved Option 3 image supplied by the user. Existing working tree was clean before implementation.

| Boundary | Implementation |
| --- | --- |
| Application shell | Existing navigation, top bar, data-source strip, profile selection, display preferences and rail untouched. |
| HGE presentation | `Galaxy.tsx` delegates only its HGE route to dedicated `HgeOperations.tsx` with scoped CSS. Confirmed and predicted sections remain separate. |
| Journal signals | Reuses `confirmedSignals`, `currentSignals`, `isHighGradeSignal`, `signalSecondsLeft` and one `useNow` clock. No parser/database/visit-history changes. |
| Candidate rules | Reuses `hgeRules`, provenance and `matchingFactions`; exact material, selected state and allegiance retained. No probabilities or material-drop confirmation. |
| Ranking and bounds | Existing combined nearby/recency comparator remains default. Honest optional sorts, four visible cards, first 50 provider reports, maximum 20 provider pages. |
| Providers | Existing `query_spansh` command, consent, SQLite cache, validation and throttling unchanged. No external query during replay. |
| Persistence | Additive versioned HGE workspace, scoped with existing `systemScope`; shared persisted HGE radius remains unchanged. |
| Race protection | Request generations plus context validation; invalidated on context/visit changes and unmount. Keyed Commander/replay mounts. |
| Handoffs | Existing System Search faction context retained. Materials and arrival links now supply the same scoped discovery contract. Matching requests reveal confirmed/search sections and consume transient handoff state. |
| Clipboard | Shared existing `CandidateSystemName` gains an optional display label; default behavior and other pages unchanged. |
| Details | Existing `StudioModal` provides centered placement, Escape, native focus trapping and restoration. No unsupported game controls. |
| System Search performance | No indexing or history-scanning code modified. Native acceptance rechecks 1,000-system tab switching in both directions. |
| Preview boundary | Same isolated preview identifier, additive preferences, updater disabled, no production identity/version/feed edits. Previous installers retained. |
| Artwork | Existing bundled assets only; no original artwork overwritten or remote images introduced. |

Relevant frontend and browser tests cover signal filtering, known/unknown/expired lifetimes, navigation/restart, jump clearing, evidence separation, radius persistence, copy/failure feedback, source age, filtering/sorts/paging, stale requests, profile/replay separation, consent, modal focus, material/faction/notification navigation and supported sizes. Native acceptance exercises the actual packaged executable and journal watcher using synthetic data. No user journal content is used in screenshots.

Regression tests regenerate legacy documentation screenshots. Those unrelated captures are preserved in a recoverable local Git stash so the original documented images remain unchanged; new HGE acceptance captures are committed separately.
