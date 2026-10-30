# Vertically resizable discoveries — Preview 0.11.0-preview.5

Use the **Drag to resize** handle along the bottom of **Current System Discoveries**. Drag down to make the entire group taller, or up to shorten it. Mining, HGE and Exobiology resize together, with independent scrolling inside each panel. Width and notification content are unchanged.

The height saves automatically after dragging and is restored after reopening the app. It also participates in Dashboard **Customize → Save layout / Load saved**. The small reset button beside the handle restores automatic height; **Reset default** also clears the custom height along with the other dashboard defaults.

Keyboard: Tab to the resize handle, then use Up/Down for 25-pixel steps or Shift+Up/Down for 100-pixel steps. Home/End select the minimum/maximum. Narrow windows retain enough space for the three stacked cards. Stored heights are bounded to prevent corrupted preferences from collapsing or expanding the panel indefinitely; current window width determines a suitable minimum.

Passed: TypeScript, the combined Windows installer build, **681 frontend tests** and **two browser workflows** exercising actual pointer dragging, keyboard bounds, reload persistence, saved layouts, reset and narrow scrolling without horizontal overflow. Existing notification delivery, voice, journal and native overlay code is unchanged; the unrelated Rust regression suite was not repeated for this UI-only change. Native desktop manual resizing remains a user acceptance check.

[Expanded dashboard screenshot](screenshots/discovery-resize/expanded-1080x960.png) · [Build/test receipt](discovery-resize-verification.json).

Close Preview and install `.tools/preview/delivery/FrameShift Command Preview_0.11.0-preview.5_x64-setup.exe`. It retains the combined Preview identity and data. The installer has not been executed automatically. Master/public remains v0.10.10; no merge, public release or production update changes were made.
