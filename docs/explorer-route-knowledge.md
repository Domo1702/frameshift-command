> Promoted to stable v0.10.8 with user release authorisation. See [stable acceptance](RELEASE-0.10.8.md). The Preview evidence below describes the original test build.

# Explorer route community coverage — Preview 0.10.8.1

Explorer Overview and Active Route now colour destination names using EDSM coverage, independently of recorded planet/arrival-star discovery flags. Silver-grey names with a faint navy-grey tint mean **Known to EDSM**. Soft copper-red names with a restrained warm tint mean **No EDSM record**. Pending, disabled, replay, stale, mismatched and failed lookups remain neutral. Labels, icons and explanatory tooltips accompany colour; the Copy and route-selection actions are retained.

No EDSM record is a potential discovery opportunity, not proof that nobody visited. A known record does not establish that every body was scanned, mapped or landed on. No scan-completeness percentage, first-footfall eligibility or whole-system discovery guarantee is inferred. Existing journal discovery badges remain scoped to the target planet or arrival star.

## Source and implementation

The user's installed OD Explorer executable identifies source commit `cf2bb5f280d8ed85772eeab72514691f79d2c0a4`. Its [RouteCells styles](https://github.com/WarmedxMints/OD-Explorer/blob/cf2bb5f280d8ed85772eeab72514691f79d2c0a4/ODExplorer/ResourceDictionaries/SystemGridStyles.xaml#L101) use `IsKnownToEDSM`, while [route parsing](https://github.com/WarmedxMints/OD-Explorer/blob/cf2bb5f280d8ed85772eeab72514691f79d2c0a4/ODExplorer/Stores/ExplorationDataStore.cs#L1116) starts asynchronous provider lookups. Its separate EDSM scan percentage is not the grey/red condition. FrameShift independently implements the community-record distinction with its own typography, colours and existing icons; no OD implementation or assets are bundled.

FrameShift uses EDSM's `/api-v1/systems` batch endpoint with explicit `systemName[]` parameters and `showId=1`. Up to 50 names are sent per batch, in route order, with requests serialised at least 2.1 seconds apart. Route cancellation skips obsolete queued work. Provider errors pause subsequent network batches for 60 seconds; the Retry action can retry immediately subject to native throttling. Exact response names and IDs are validated, and available system addresses must match the route destination. Only a successful, valid array response can establish that a queried name was absent.

The existing **Allow EDSM system lookups** consent covers these queries; Settings describes the route lookup. Only destination system names are sent. Requests do not include Commander identity, journals, inventory or body scan history. Backend consent/replay checks run before cache reads and again after a network response. Replay always blocks the command, including cached results. When the live selected Commander is not being watched, only current cached reports are requested. Reports expire after six hours and persist in SQLite's existing external cache; React query state is scoped to Commander/replay and route names.

The UI renders immediately and retains neutral names while batches run. External replies do not update journal records or Exobiology matching. Old-route results are scoped to their original query and cannot repopulate a replacement route. Long routes are checked in background batches rather than blocking scan updates.

## Verification and delivery

TypeScript and the combined Preview build passed. The full frontend suite passed 661 tests; all 95 Rust tests passed, with one pre-existing ignored test. Nineteen unique browser checks cover this addition and existing discovery/overview regressions, including four widths, Copy, Active Route reuse, pending/error/retry, consent, replay, long names and late route replacement. The final nine-test route suite passed after the spacing and request-backoff changes.

The packaged Preview passed eight native checks: no-consent rejection, cache-only miss, a real Sol/synthetic-missing EDSM query, canonical cache reuse, persistence after application restart, primary/minimum geometry, consent withdrawal and replay rejection. Synthetic journal bytes were unchanged. [Native receipt](route-knowledge-native-verification.json), [build/test receipt](route-knowledge-verification.json), [primary screenshot](screenshots/route-knowledge/native-overview-1080x960.png), [minimum screenshot](screenshots/route-knowledge/native-overview-560x600.png). Screenshots contain synthetic QA data.

The installer is `.tools/preview/delivery/FrameShift Command Preview_0.10.8-preview.1_x64-setup.exe`, built through the shared Preview builder with identity `com.frameshift.command.preview`. It has not been installed automatically or published publicly. Production v0.10.7, Master and the production updater remain unchanged. EDSM coverage depends on community submissions and provider availability.
