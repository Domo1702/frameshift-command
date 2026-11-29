# Tactical HUD mockup artwork

The four supplied cockpit mockups are the reference for the HUD layer. The layout uses their stepped activity banner, beveled plates, picture tiles, divided readouts, segmented meters and colored notification cards.

Open **Settings → Tactical HUD — Experimental**, choose an activity and select **Expand preview** for a larger comparison. Choose **Restore this layout** on any activity to apply its reference positions. Saved custom positions and named profiles carry forward. Original untouched Phase 0 default slots update automatically.

In the **Layout editor**, select the left or right support panel to turn it with **Twist (Y axis)** or rotate it in the view with **Tilt**. Its frame, text, icons and dividers follow the same plane in the cockpit preview and the native overlay. Each activity has its own reference angles. Saving a layout profile includes both angles, and restoring the layout applies the reference angles again.

In Mining, select **Prospector advisory** to adjust its position, scale, opacity, twist, tilt and visibility independently. You can also drag it in the preview or move it with the arrow keys.

The live renderer draws the HUD over the actual game window. The preview uses its own cockpit scene plates. The game supplies its radar, target reticle and central instruments. The six notification rows in the untouched preview and desktop test mode are demo examples. Demonstration readings carry the DEMO DATA label. Production cards present available journal and Status.json readings. [Phase 1 implementation](PHASE-1-IMPLEMENTATION.md)

## Artwork and type

The shared sprite sheet imports icon silhouettes, mining ingots, the bio specimen, the target illustration and the FrameShift wordmark from the four user-supplied mockups. The sprite coordinate map is in src/lib/tactical-hud/sprites.json. The artwork painter rebuilds shapes, highlights, strokes, typography and dynamic data from those references. The source images have flattened text. Roboto Condensed was chosen to match its proportions and is applied by the same renderer in the preview and native overlay. [Roboto Condensed upstream and OFL licence](https://github.com/google/fonts/tree/main/ofl/robotocondensed)

The raster layers carry alpha and preserve their proportions on wide and narrow viewports. The native process receives only HUD artwork and positioning. It continues to own game tracking, compositing, click-through input, expiry and visibility gating.

## Screenshots

- [Mining](screenshots/mining.png)
- [Exobiology](screenshots/exobiology.png)
- [Combat](screenshots/combat.png)
- [Notifications](screenshots/notifications.png)

## Verification

The side-panel alignment update passed nine HUD unit checks and two browser checks, including saving and restoring angles in an ultrawide layout. The Windows native overlay accepted the adjusted artwork during the desktop smoke test with synthetic journal data.

The enlarged browser previews were captured at 1382×778. The Windows application smoke exercised all four activities, the shared artwork transport, emergency hide, helper recovery and the synthetic journal and target window. The native pixel fixture verified that premultiplied artwork blends over its backing window and leaves pointer hit testing and focus on the backing window. HUD unit and browser checks passed. The Rust Preview suite passed 165 checks with two ignored. The broader frontend suite reproduced the pre-existing CombatShipArt checksum failure. Real-game and Linux X11 acceptance remain open.
