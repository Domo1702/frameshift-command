# Overlay IPC protocol v2

Windows uses two private inherited pipes. Linux uses a connected AF_UNIX socket pair inherited as stdin and stdout. Each restart creates a fresh channel. The endpoint is owned by the FrameShift parent process.

| Logical action | Application representation |
| --- | --- |
| Overlay.Start, Overlay.Stop, Overlay.Restart | tactical_hud_action with start, test, stop or restart |
| Overlay.GetStatus | tactical_hud_status |
| Overlay.EmergencyHide | tactical_hud_action with hide, or resume for explicit recovery |
| Overlay.SetMode | Validated requested mode and resolved presentation |
| Overlay.SetVisibility | Validated visibility preferences, gated by Rust |
| Overlay.SetLayout, Overlay.SetScale, Overlay.SetOpacity, Overlay.SetTheme | Validated version 1 configuration and regenerated presentation |
| Overlay.ShowNotification, Overlay.ClearNotifications | Production notification engine, notice actions and regenerated scene. Explicit demo replay uses isolated fixture state |
| Overlay.UpdateTelemetry | Revisioned production snapshot to the application, then a coalesced presentation frame to the helper |
| Overlay.ResetLayout | Restores an activity layout or all HUD defaults |

Representative JSON at the Tauri and fixture boundaries:

    {"action":"start"}
    {"action":"hide"}
    {"version":1,"enabled":false,"mode":"mining","notificationSeconds":5}
    {"seq":12,"at":1760000000000,"type":"menu","value":6}

The native transport uses newline-terminated UTF-8, with tab-separated fields and strictly increasing command IDs. The maximum command line is 4 MiB. Renderer replies are limited to 512 bytes. The helper validates protocol version, bounds, strings, encoding and decoded lengths. A scene carries up to 18 cards and at most 850,000 decoded artwork pixels.

    HUD  2  id  Frame  test  permitted  allowInactive  expectedProcessStartMs  monitor  emergencyChord  cardCount  card…
    HUD  2  id  Gate   permitted  expectedProcessStartMs
    HUD  2  id  Emergency  latched
    HUD  2  id  Stop
    READY  2  rendererName
    ACK  2  id  ok-or-error
    STATUS  2  detected  focused  minimized  shown  windowInstance  gameStartMs  frameMs  presentsPerSecond  memoryMiB  reason  hotkeyReady
    EMERGENCY  2
    ERROR  2  reason

Each card carries x, y, width, height, font, border and glow, then accent, text and background as unsigned decimal RRGGBBAA, an expiry in epoch milliseconds (0 for persistent cards), title, row count, rows and base64 artwork. The managed probe can send a dash for the basic geometric fixture. The game session is bound to expectedProcessStartMs. Desktop test mode uses zero.

In Phase 1 the Tauri frame also identifies its production session and scene revision. These are parent-side metadata. The parent rejects stale session artwork for visible delivery and strips transients from superseded revisions after reconnect. Production frames exclude the demo label. Prototype test frames require it. Transient textures fade at the helper, without a protocol change or rendering-rate data messages.

The 2.0.1 parent validator treats the reserved card ID `demo` as the demonstration marker.
An enabled fixture scene contains exactly one persistent marker. Production scenes reject that ID,
including invalid case variants. Display titles and marker artwork use the application language.
The parent maintains separate fixture and production vectors and sends only the selected provider.
The native protocol remains version 2 with its existing artwork, text, geometry and message limits.

The redacted support report advances to schema 3. It retains `configured` as the accepted runtime
configuration, adds `savedConfiguration`, `applicationLanguage`, and `synchronisation` with
requested configuration, validation state, attempt/success times and a sanitized failure. The renderer
section records the last startup or IPC failure using fixed diagnostic messages. The application's
reviewed report also includes safe frontend preference and delivery status, including failures before IPC.

Configuration Mode adds transient parent-side presentation metadata for the selected preview monitor and
configuration state. Its frame uses the existing desktop test provider with a zero process start, including
when the saved presentation target is VR. The supervisor keeps the saved gameplay scene and settings available
for restoration. The existing action command accepts a configuration heartbeat while the editor is open.
After five seconds without that heartbeat or another configuration frame, the supervisor releases the override.

Artwork starts with width and height as 16-bit little-endian integers and contains premultiplied BGRA pixels. A packet header stores count minus one in the low seven bits. A set high bit repeats one pixel for count pixels. A clear high bit copies count literal pixels. The scene and tile size limits apply before compositing.

Changed scenes transmit their artwork once. The parent uses a small Gate record for subsequent visibility changes and for heartbeats about every 350 ms. The helper hides and exits after roughly 1.6 seconds without a heartbeat or when its input closes. The supervisor checks handshake, status and acknowledgement deadlines. On shutdown it sends Stop and terminates the child if the bounded grace period expires.

The HUD hotkey latches emergency hide inside the helper and reports `EMERGENCY` to the parent. The parent also sends `Emergency 1` for the application control and reasserts the latch after a helper restart. It can queue a single emergency hide behind an in-flight layout update. The helper hides both outputs before acknowledging. Only an explicit resume sends `Emergency 0`, and the helper still requires a subsequent eligible gate. Ordinary frames and gates cannot release the latch. A helper and parent must come from the same package.

Phase 7 retains the version-2 desktop frame unchanged. With another presentation target the same helper accepts the following records:

    HUD  2  id  VrFrame  target  vrPermitted  seated  calibration  excludeYaw  excludePitch  panels…  baseFrame…
    HUD  2  id  VrGate  desktopPermitted  vrPermitted  expectedProcessStartMs
    VRSTATUS  2  reason  headset  tracking  dashboard  gameScene  shown  calibrated  uploadMs  uploads

The Windows cockpit mirror uses an optional prefix between the request id and the existing VrFrame or VrGate body.
The matched parent and helper use the same v2 envelope. An unprefixed frame or gate clears mirror settings.

    Mirror  mainHwnd  parentPid  sessionMs  permission  commandCounter  show  shortcutIndex  alongside  x  y  z  yaw  pitch  roll  width  opacity

Rust obtains the HWND from the main Tauri window. The helper checks the owner before capture. Permission 0
cancels the request, 1 temporarily suppresses capture and 2 permits a verified cockpit. A changed counter
applies a local Show or Hide exactly once. Initial connection and session changes consume the current counter
without showing. Shortcut index zero disables the toggle, 1 through 12 select Ctrl+Shift+F1 through F12.
Position is in metres, positive right/up/forward. Rotation uses degrees, width is in metres and opacity is
a fraction. VRSTATUS appends an independent mirror reason after uploads. Shown covers either output. No image data crosses the channel.

Targets 1–4 mean VR only, Automatic, Desktop and VR, and Disabled. Four spatial panel settings precede the base frame, in left, right, notification, strip order. Each carries enabled, yaw, pitch, distance, angular width, roll and opacity. Each base-frame card in a VrFrame has one leading slot ID in the range -1 to 3. Minus one identifies ordinary artwork with no VR mapping. Calibration is a session command counter. A reconnect does not capture a stale reference. The helper independently verifies the current scene process and tracking before showing a panel.
