# Balanced Explorer overview — Preview 12

The selected Option 1 layout is implemented in the existing combined Preview. Current System and Route share the top row; Exobiology Findings spans the full width below. Body metadata is shown once in a slim group header, followed by compact species rows with evidence, samples, base value and the existing sampling action. Species text is 15 px at the primary half-screen size. Green identifies journal species; amber marks predictions; tentative possibilities use a muted badge. Full prediction evidence remains in tooltips and the sampling view.

Each body header is a keyboard-operable collapse button. Groups start expanded and reset when the selected Commander, live/replay scope or current system changes. Same-system discoveries update in place. This is transient display state, not a new saved preference or a change to the underlying signal count. Existing workspace view, route and personal preferences still persist.

The top cards retain system and route copying, body details, View all bodies and Open route planner. Compact System rows show body/type/biological signals; arrival and Cartographic estimates remain in the type tooltip and full body details. Route value estimates remain in destination tooltips and the full planner. Unknown distances and unscanned destinations stay explicitly unknown. Long destinations wrap.

At narrower content widths the top cards stack and the page can scroll vertically. Each list also scrolls independently. Wide/full-portrait windows retain compact content rather than stretching it to fill the entire screen. The primary validation uses a 1080×960 native outer window (1064×921 client), including native chrome. No screenshot example Commander or estimate is embedded as application data.

This change leaves the Preview 11 regional prediction model intact: alternatives are not extra signals, tentative context remains labelled, body ranges are incomplete when appropriate, and candidate prices never increase collected earnings. The collected Cartographics and Exobiology base/conditional bonus strip, sale cutoffs, provider consent, journal updates, replay isolation, trackers and renderer recovery remain available.

## Validation and screenshots

See [build/test receipt](exobiology-balanced-verification.json) and [native acceptance](exobiology-balanced-native-verification.json). Captures use synthetic journals/data only:

- [Native half-screen overview](screenshots/exobiology-balanced/native-1080x960.png)
- [Native six-alternative body](screenshots/exobiology-balanced/native-six-alternatives-1080x960.png)
- [Browser three-body example](screenshots/exobiology-balanced/browser-1064x921.png)
- [Narrow stacked cards](screenshots/exobiology-balanced/browser-744x961.png)
- [Full portrait client](screenshots/exobiology-balanced/browser-1064x1881.png)

## Install and return to stable

Close Preview and run `.tools/preview/delivery/FrameShift Command Preview_0.10.2-preview.12_x64-setup.exe`. Launch **FrameShift Command Preview**. It updates the same `com.frameshift.command.preview` application and retains its existing isolated data. It has not been installed automatically. The local installer is unsigned; no public release or production updater feed change is included.

Return to stable by closing Preview and using the existing production shortcut. Stable source, installation and data are unchanged. To remove the test application, uninstall Preview only. Collapsing groups is temporary and does not modify journals or sampling records.
