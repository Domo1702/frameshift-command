# FrameShift Command 2.1.0 — HUD Settings

Open Settings → Tactical HUD — Experimental. Choose **Enter Configuration Mode** to open the layout editor
and show the desktop HUD immediately, even when Elite Dangerous is closed, unfocused, or the gameplay HUD
is switched off. The demonstration badge identifies sample data. The interactive cockpit preview lets you
drag panels or move them with the arrow keys, and the layout editor controls panel visibility, scale,
opacity, position, tilt, colour, background, font, border and glow.

- **Save & Exit Configuration** stores the complete edited preferences and restores gameplay behavior.
- **Cancel Changes** restores the saved settings. Escape and the configurable shortcut also cancel the draft.
  The shortcut operates while HUD Settings is open. The existing emergency hide control and optional
  system-wide emergency hide shortcut remain available.
- **Reset HUD Position** selects the primary preview monitor and restores the default panel coordinates,
  including saved layout profiles, while retaining appearance and panel visibility.
- **Reset HUD Settings to Defaults** restores the full HUD preference defaults, including the gameplay opt-in.
- **Keep HUD visible when game loses focus** persists the existing focus-loss preference. It defaults to off.
  Game session, minimized-window, menu, context and emergency gates still apply in gameplay.

The desktop preview stays topmost and click-through. All pointer and keyboard interaction takes place within
FrameShift's editor, so the transparent native window cannot capture game or desktop input. Select a display
using **Preview monitor** (zero-based monitor index, or -1 for the primary display). The native renderer
enumerates the current monitors and falls back to the primary display when the selected index is unavailable.
Normalized panel coordinates are bounded to their supported regions, including on different display sizes.
Windows uses per-monitor DPI-aware pixel coordinates. The desktop configuration preview is available even
when the saved gameplay presentation target is VR.

The draft is held for the lifetime of the configuration editor. Leaving HUD Settings cancels it. The native
parent releases the configuration override after five seconds without an editor heartbeat. It still uses the
saved notification and adaptive layout preferences for live telemetry and Elite Intel communication.
Configuration uses the read-only journal flow and does not change game data.

## Desktop acceptance

- With a running game in borderless or windowed mode, switch focus between the game, FrameShift, and another
  desktop app. Confirm that the regular HUD hides when unpinned and remains visible when pinned.
- Enter Configuration Mode with the game focused, unfocused and closed. Change layout, appearance and display
  settings while the demonstration overlay remains visible. Save, cancel, use Escape, and leave the settings
  page. Confirm that gameplay visibility resumes and that restarting FrameShift never opens the draft.
- Move the game and FrameShift between monitors with different DPI settings. Select a secondary preview display,
  disconnect it, and verify fallback and position reset. Confirm that no transparent area intercepts input.
- Exercise the existing gameplay menus, game restart, emergency hide, VR presentation and Elite Intel
  voice and layout commands.

The browser UI test exercises transaction persistence, simulated focus suppression and cancellation.
The Windows app test exercises the native renderer with an isolated preview data directory and synthetic
game window and journal. Physical monitors, DPI combinations and live game acceptance require the corresponding
desktop hardware and session.
