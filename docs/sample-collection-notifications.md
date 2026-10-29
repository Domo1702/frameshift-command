> Promoted to stable v0.10.9 with user release authorisation. See [stable acceptance](RELEASE-0.10.9.md). The Preview evidence below describes the test build.

# Compact sample collection and faster delivery

The shared Preview 0.10.9.1 adds a compact green collection card for actual ScanOrganic Log, Sample and Analyse events. It shows the recorded organism/variant name, recorded sample progress, estimated base credits and a conditional first-logged scenario. The bonus column is the **total** at five times base, not an additional five-times award. Eligibility remains unverified and payment requires complete analysis and sale. Unknown species rewards or partial sample sequences remain Unknown / ? rather than invented values.

Settings → Notifications → **Show sample collection cards** independently disables these notices. Exobiology category and existing Commander sample/analysis filters still apply. Select game-only or Both, enable the game overlay, choose top/bottom/corner placement, size and opacity, and use **Test sample collection** before returning to the game. The existing 3/5/8-second duration remains configurable; default is three seconds. Tests are labelled and never treated as discoveries. Existing overlay delivery consent is not silently enabled.

The game card uses silver-white base figures, mint-green conditional totals, a dark navy background and restrained green edging. Native game windows are 360×172, 440×184 or 520×208 logical pixels before DPI scaling, smaller than generic discovery windows. Existing click-through, no-activate, topmost, foreground/minimise gating and monitor/client bounds are retained. Exclusive fullscreen and actual game foreground acceptance remain manual; this update does not claim a new game-foreground certification.

## Delay investigation

OD Explorer's installed-version [collection template](https://github.com/WarmedxMints/OD-Explorer/blob/cf2bb5f280d8ed85772eeab72514691f79d2c0a4/ODExplorer/Notifications/ExoBioNotificationPart.xaml) and [display model](https://github.com/WarmedxMints/OD-Explorer/blob/cf2bb5f280d8ed85772eeab72514691f79d2c0a4/ODExplorer/Notifications/ExoBioNotification.cs) expose the name, estimated value, colony range and scan stage. Its live notification settings were inspected without changing settings. FrameShift uses its own layout and reference values, adding the requested base/conditional-total distinction.

In FrameShift 0.10.8 a ScanOrganic input could emit an opportunity and a collection notice, placing the desired sample behind multiple three-second cards. One isolated packaged test with 1,000 synthetic history systems measured **6,024 ms** from journal append to the first sample popup while an earlier discovery was displayed.

ScanOrganic now emits its collection card without a preceding duplicate opportunity. Fresh samples supersede older active discovery popups while preserving their history; obsolete queued sample steps are replaced by current progress. Other discovery queue fairness remains intact. Queue fallback ticks drop from 200 to 100 ms, foreground probe spacing from 500 to 100 ms when needed, and collection entry animation from 240 to 120 ms. The native ready/show handshake, common display deadline and history/replay baselines remain intact.

The packaged Preview measured **109 ms** for Log behind an older popup, **106 ms** for Sample and **110 ms** for Analyse in the same synthetic workload. This measures journal append to app popup DOM availability, not the delay before Elite writes its journal or guaranteed on-screen game latency. Game delivery retains the native presentation handshake and existing compatibility limits.

## Validation

TypeScript and the combined Preview build passed. The full frontend suite passed **665** tests; native-feature Rust tests passed **99**, with **two ignored**. Twenty-one unique browser checks cover new cards and existing notification regressions. The initial browser run passed 20 checks and exposed a test navigation error: reload returned to Dashboard, so the test was corrected to reopen Settings; the final five collection checks passed. This was not a lost saved preference.

Packaged Preview checks cover quiet historical import, an earlier discovery, Log/Sample/Analyse delivery, both credit figures, three-second collection expiry and persistence of the independent switch. Tests use isolated data, synthetic journals and no real journal writes. Actual game foreground/fullscreen/multi-monitor acceptance remains manual.

[Verification receipt](sample-collection-verification.json) · [Native collection](screenshots/sample-collection/native-preview.png) · [Game card](screenshots/sample-collection/game-card-440.png). The game-card image is an actual browser render of the overlay component, not a screenshot over live gameplay.
