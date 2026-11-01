# Vertically resizable discoveries — v0.11.0

Included in stable v0.11.0 and combined Preview 6. The validation figures below
describe the original Preview 5 change; current stable acceptance is in
[the release report](RELEASE-0.11.0.md).

Use the **Drag to resize** handle along the bottom of **Current System Discoveries**. Drag down to make the entire group taller, or up to shorten it. Mining, HGE and Exobiology resize together, with independent scrolling inside each panel. Width and notification content are unchanged.

The height saves automatically after dragging and is restored after reopening the app. It also participates in Dashboard **Customize → Save layout / Load saved**. The small reset button beside the handle restores automatic height; **Reset default** also clears the custom height along with the other dashboard defaults.

Keyboard: Tab to the resize handle, then use Up/Down for 25-pixel steps or Shift+Up/Down for 100-pixel steps. Home/End select the minimum/maximum. Narrow windows retain enough space for the three stacked cards. Stored heights are bounded to prevent corrupted preferences from collapsing or expanding the panel indefinitely; current window width determines a suitable minimum.

Passed: TypeScript, the combined Windows installer build, **681 frontend tests** and **two browser workflows** exercising actual pointer dragging, keyboard bounds, reload persistence, saved layouts, reset and narrow scrolling without horizontal overflow. Existing notification delivery, voice, journal and native overlay code is unchanged; the unrelated Rust regression suite was not repeated for this UI-only change. Native desktop manual resizing remains a user acceptance check.

[Expanded dashboard screenshot](screenshots/discovery-resize/expanded-1080x960.png) · [Build/test receipt](discovery-resize-verification.json).

For stable, use Settings → Check for updates or the official v0.11.0 installer.
For isolated testing, close Preview and install the current combined Preview 6.
The channels retain separate identities/data. No installer is executed automatically.
