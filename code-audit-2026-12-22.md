# FrameShift Command integrity review

22 December 2026 | Local branch review, repository audit and checklist review

**Recommendation** • Hold HUD configuration for fixes to preference persistence. Address the two consent gaps before relying on opt-out during ongoing requests. No source changes were made.

| Scope | High | Medium | Low |
| --- | ---: | ---: | ---: |
| Changes on 2.1.0 | 2 | 4 | 1 |
| Existing code and tooling | 3 | 4 | 1 |
| Checklist | 2 | 4 | 1 |

## Top fixes

1. Keep resets inside a draft so cancelling recovers saved layouts and the gameplay opt-in (#1).
2. Protect the last known settings when the initial read fails (#8).
3. Check current consent before every subsequent AI request and every delayed Spansh attempt (#9 and #10).
4. Remove failed Elite Intel edits from the draft while retaining unrelated user edits (#2).
5. End the native preview when the editor closes, including during a failed save (#3).

## Local review

The working tree and index were clean, with no untracked files. Local `origin/HEAD` resolved to `origin/master` at `842f4b6`, also the merge base. The reviewed range was `origin/master...6250259` on local `2.1.0`, seven commits by Domo1702, 32 files, 964 additions and 86 deletions. The branch has no upstream. No fetch, PR update, release action or remote state change was performed. The patch destination named in AGENTS.md is 2.0.1. The local feature work here is recorded separately in docs/PREVIEW.md:76.

The branch adds a HUD settings draft, desktop demonstration frames, a five-second native timeout, reset and shortcut controls, and recorder and Elite Intel coverage. The preference adds `configurationHotkey`. The presentation adds `configuration` and `configurationMonitor`, status adds `configuration`, and the action command handles `configuration-heartbeat`. Older presentations have Rust defaults. The native wire format stays at version 2. No new dependencies, migrations, lint suppressions or lint settings changes were found. The Elite Intel tool names and payloads stay the same.

### Findings introduced or exposed by the change

1. **src/components/tactical-hud/settings/ConfigurationControls.tsx:52-68** • High • logic, data integrity

   The inactive panel promises that changes save only on Save & Exit (English overlay.json:6). Both resets remain enabled outside a draft. The store immediately saves those edits at store.ts:180-187. Resetting defaults clears profiles and turns gameplay off. Position reset also rewrites saved profiles. An in-memory probe observed a preference write with no active draft, enabled false and opacity 0.94. There is then no Cancel button. Enable resets only in a draft or open a draft before applying them. Clarify which other controls autosave. Test both resets with a named profile, cancel, then reload.

2. **src/lib/tactical-hud/store.ts:284-290** • High • concurrency, data integrity

   A failed voice layout write restores the saved snapshot but only restores the draft if it is still the exact object originally submitted. Reproduced with a saved Combat layout, a pending Exobiology command and a subsequent opacity edit to 0.51. After rejection the saved snapshot was Combat, the draft was Exobiology, and Save & Exit wrote Exobiology. Roll back the fields the failed request still owns, retaining newer edits. Add a deferred-rejection test covering both an unrelated edit and a newer deliberate layout selection.

3. **src/lib/tactical-hud/store.ts:164-178** • Medium • concurrency, robustness

   The unmount cleanup at ConfigurationControls.tsx:141-147 calls cancel once. While saving, the busy guard discards it. A failed write then leaves the draft active. The app-level runtime (App.tsx:131, store.ts:573-595) keeps renewing the native lease every 350 ms even after the settings component has gone. This defeats the five-second timeout described in HUD-SETTINGS.md. A simulated unmount cancellation followed by rejection left configuration active with busy false. Tie heartbeat ownership to the mounted editor and remember a pending close through save completion. Test navigation during a rejected write and verify preview shutdown. Preserve retry when the editor stays open.

4. **src/lib/hud-voice.ts:79-80,100-111,127-131** • Medium • logic, contract

   Layout commands consult `config`, which now holds the draft. The gameplay snapshot is `configuration ?? config` (store.ts:343). With gameplay enabled in Combat and an unsaved toggle to off, the real selector returned `hud_disabled` without reading live state. The inverse can admit a temporary request while saved gameplay is off. Use one gameplay selector for eligibility, wait decisions and the response. Test both directions during a live session. See docs/ELITE-INTEL.md:340-342,360-386.

5. **scripts/test-tactical-hud-app.mjs:126-129** • Medium • testing

   The monitor fallback check first establishes visibility, selects monitor 31 and immediately tests the same visibility flag. It can pass before a new frame arrives or if the monitor input is ignored. Wait for the changed frame acknowledgement and verify the resulting window bounds against a known primary work area. Alternatively exercise monitor resolution with a controlled two-display list. The recorder test checks the outgoing index only.

6. **src/lib/tactical-hud/store.ts:46,579-585** • Medium • contract, robustness

   The hand-written optional status field mirrors a required Rust boolean (tactical_hud_desktop.rs:51). A missing value is treated as an explicit end of configuration and discards the draft. The generic command supplies no runtime check. Generate the status contract from Rust and validate the heartbeat result before cancelling. Test an absent or malformed flag separately from an explicit false. CODING_STANDARD.md:249-257 requires this. The generated Combat types in tactical-hud/client.ts and schema check in hudExport show existing approaches.

7. **src/components/tactical-hud/settings/ConfigurationControls.tsx:10-117** • Low • convention, readability

   The new component combines actions and option fields in more than 100 lines, with the shortcut hook in the same file. Move the hook to `use-configuration-shortcut.ts` alongside use-preview-scene.ts and use-panel-editor.ts. Separate the action and options sections or explain their cohesion as required by CODING_STANDARD.md:129-132,238-241.

## Repository audit

The Rust journal reader feeds state projections and SQLite persistence. Tauri exposes snapshots, preferences, provider lookups and HUD commands. React renders the resulting state and holds UI drafts. A supervised C++ helper draws the desktop HUD. The following issues predate this branch except for the new configuration entry path called out in #8.

8. **src/lib/tactical-hud/store.ts:318-338** • High • data integrity, error handling

   A failed preferences read marks the store ready with defaults and caches the completed boot promise. The new entry action at line 162 clears the warning. A simulated read failure followed by entry, an opacity edit and Save produced a full write with zero profiles and no second read. A transient failure can therefore replace existing settings once storage recovers. Keep a distinct unreadable state, allow retry, and block full replacement until a read succeeds or the user explicitly chooses defaults. Test a failed read followed by a successful read of a named profile. An absent preference is already distinguishable from an error in db.rs:1544-1554.

9. **src-tauri/src/ai.rs:149-150,206-213** • High • privacy, concurrency

   ask_ai checks consent once (desktop.rs:1752). The assistant can then make up to five HTTP calls, appending local tool results after a response. Switching sharing off while the first call is pending does not stop a later call from sending newly requested records. Check a current consent or cancellation token before each send, and stop the loop on revocation. Test with a mock first response requesting inventory after opt-out. Require only one request. This is a source trace, with no live disclosure observed.

10. **src-tauri/src/spansh_gate.rs:161-183** • High • privacy, concurrency

    query_spansh checks opt-in and replay state before and after the provider call (desktop.rs:1634-1672). Inside that call the gate waits for a slot and may retry twice. The send closure at providers.rs:707 has no check after the wait. An opt-out or switch to replay while queued can therefore still be followed by a network request. Reject stale work after each acquisition and before sending, including market lookups at markets.rs:210. Test a queued request and a throttled retry with a fake transport. This is a source trace. No live request was made to Spansh.

11. **src/lib/snapshot-stream.ts:57-63** • Medium • robustness, performance

    Recovery immediately fetches again while the returned revision is below the highest event revision. Repeated valid but stale replies have no limit, delay or progress check. With wanted revision 3 and a source repeatedly returning 2, the probe reached its six-call safety cap. Bound attempts with no progress, report a recoverable sync error, and retain the existing test for a newer event arriving during recovery. This establishes the receiver behaviour under stale inputs. A sustained backend stall was not observed.

12. **src-tauri/src/ai.rs:159-163** • Medium • robustness, performance

    The response is decoded directly via reqwest JSON without an application byte limit. The output token setting does not bound the HTTP body or metadata. Use the existing http.rs:68 read_capped helper before parsing, as providers.rs:729-735 does. Test oversized declared and streamed bodies.

13. **src-tauri/src/desktop.rs:1780,1796-1803** • Medium • error handling, data integrity

    The assistant drops SQLite row errors and decode errors for saved builds and cached reports. A partly unreadable collection can look complete or empty to the model. Propagate storage failures. For corrupt cached reports, document the allowed degradation and flag partial results without logging personal data. Test a good row beside a malformed one. Compare provider_cache.rs:14-23, where a deliberate cache miss is documented and SQL errors propagate.

14. **tsconfig.json:7-15** • Medium • tooling

    The root compiler configuration omits noUncheckedIndexedAccess, exactOptionalPropertyTypes and verbatimModuleSyntax required at CODING_STANDARD.md:226-227. The normal check passed. A separate no-emit run with all three options produced 1,224 diagnostics, including TS2375 at App.tsx:313 and TS2379 at tactical-hud/store.ts:379. This count covers the current project, without attribution to the branch. Introduce a measured migration and ratchet the count down before making the stricter check mandatory.

15. **scripts/verify-local.ps1:26** • Low • tooling

    Quick verification stopped at format:check with 846 files flagged. On this Windows installation Git checked LF blobs out as CRLF (core.autocrlf=true). The same check passed on the same detached revision checked out with LF. Define LF checkout rules for the text covered by Prettier or document an LF checkout for verification. Avoid mass reformatting code for this result.

## Review of check-code-integrity.md

The strongest parts are its requirement to verify search hits in context, separate new defects from existing ones, and state actual coverage. Keep those rules. The following references are to the attached Desktop file.

16. **check-code-integrity.md:11-12,36-41** • High • workflow

    A review can update a shared PR branch and switch the local checkout. That changes the reviewed revision, can trigger CI and can invalidate the checks just read. Default to reporting divergence. Only update when separately requested, then resolve the new head and recheck CI for that SHA. Use a detached checkout for line references.

17. **check-code-integrity.md:165-166** • High • data integrity

    The specified relative path and the phrase “in the repository root” conflict. From this checkout the relative path resolves to the drive root. The repository already tracks code-audit.md with decisions referenced by ARCHITECTURE.md:50-52. Resolve the root with `git rev-parse --show-toplevel`, choose a unique dated filename and create it exclusively. Retain the inline option.

18. **check-code-integrity.md:8-9,16-21** • Medium • workflow

    The checklist relies on CLAUDE.md and refers to two sources while listing one. Neither CLAUDE.md nor DEVELOPERS.md exists here. origin/HEAD identifies the default branch and can differ from an integration branch. Prefer an explicit comparison or the PR base, then the documented integration target, with origin/HEAD as a disclosed fallback. Read AGENTS.md, ARCHITECTURE.md and CODING_STANDARD.md. Record the actual merge base.

19. **check-code-integrity.md:26-31** • Medium • coverage

    A plain git diff omits staged contents and untracked files. Require separate staged and unstaged diffs, plus an inventory of untracked non-ignored files with targeted reading. Compare unpublished commits against the configured upstream. If none exists, state the chosen comparison explicitly.

20. **check-code-integrity.md:34-41** • Medium • testing

    A blanket stop on failed checks loses useful review findings. Distinguish failing, pending, skipped, unavailable and stale checks. Block a readiness verdict when required evidence is missing. Continue independent source review whenever an exact readable head is available.

21. **check-code-integrity.md:80-83,158-160** • Low • clarity

    An optional, unconfigured tool and a broken required gate need different treatment. Record optional gaps under coverage and count only evidenced violations. Request up to five top fixes so a small review never needs filler.

22. **check-code-integrity.md:44-49,68-78** • Medium • tooling, coverage

    A build can write generated schemas, caches and test artifacts. Rust tests here also write bindings. Specify an isolated checkout of the exact revision with existing dependencies, account for the project's detached-test rule, and compare output from an empty generation directory. Extend the scope to touched native and acceptance code, since the renderer and probe are C++. Include project localization, Playwright and native acceptance prerequisites. Keep installer creation separate from review.

**Suggested replacement defaults**

> Review the specified revision without modifying branches, PRs or existing reports. Read project instructions first. Record the exact base, head, working-tree scope and any missing evidence. Use an isolated checkout for checks that generate files. Report each required gate's result and distinguish optional gaps. Write a new dated report under the resolved repository root unless inline output was requested. Stop only work that depends on a missing prerequisite.

## Coverage and evidence

All tests and builds used detached copies of 6250259bdc8d5ed4bb9716115b41fbc969511d38 and existing dependencies. The temporary LF copy used the same Git objects. The normal Quick script stopped on formatting. Remaining gates were run individually.

| Check | Observed result |
| --- | --- |
| Branch whitespace, localization validation and Node i18n tests | Passed. Quick reached Prettier after both localization steps. |
| Prettier | Failed with CRLF on Windows. Passed with committed LF endings. See #15. |
| Configured TypeScript, ESLint, Vitest | Passed. 156 test files, 4,764 tests. The separate stricter probe failed as described in #14. |
| npm audit at moderate threshold | Reported zero vulnerabilities. No cargo-deny or cargo-audit gate found in the project workflow. |
| Frontend build | Passed with a chunk-size warning. The largest JS bundle was 5,253,766 bytes minified. No baseline size comparison was made. |
| Rust fmt, locked all-target/all-feature Clippy with warnings denied | Passed using the existing MSVC toolchain and local Cargo cache. |
| Rust all-feature tests | 549 passed, 19 ignored. The ignored tests were not run. |
| Generated output | 195 export tests passed with an empty alternate output directory. Both the regenerated tree and the 197 tracked files matched after line-ending normalization. |
| Playwright in Edge | 285 passed using three workers, including the HUD settings workflow. |
| Additional probes | In-memory TypeScript with simulated bridge calls, deferred storage rejection and stale snapshots. Observed #1-4, #8 and #11 at the store or receiver boundary. No permanent tests added. |

**Review depth** • Ranked source by size, change frequency over 12 months and boundary risk. The busiest files included desktop.rs (65 commits), lib.rs (54), db.rs (51) and state.rs (44). Large modules included hud_telemetry.rs, state.rs, db.rs and mining_intel.rs. Searched for discarded errors, unchecked conversions, channel and async patterns, rendering sinks and skipped tests. Findings above use the surrounding implementations.

- Read in full the HUD store, configuration controls, settings helpers, synchronisation, HUD voice adapter, serial queue, bridge, startup client, snapshot receiver and its unit tests, consent client, Rust credentials, AI, HTTP, provider cache and Spansh gate modules, HUD settings guide and attached checklist.
- Sampled the remaining branch changes, Rust desktop command paths, HUD presentation and supervisor, adaptive preferences, recorder tests, Windows and X11 monitor selection, journal and SQLite paths, provider calls, React settings, localization, compiler configuration and CI. Reviewed the documented Elite Intel contract against the changed paths. No protocol change was proposed.
- This is a risk-based repository audit. Large state, telemetry, journal, mining, database and UI modules were not read end to end. Remaining feature internals, exhaustive translation accuracy, physical displays, live game, headset, native WebView2 acceptance, Linux runtime, live provider and Elite Intel peer behaviour remain unverified. No Preview installer, release build, or cloud job was requested or run. For deeper coverage, review journal/index recovery, state projections and the remaining feature modules separately.
