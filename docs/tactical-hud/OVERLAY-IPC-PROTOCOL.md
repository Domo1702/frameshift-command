# Overlay IPC protocol v1

Windows uses two private inherited pipes. Linux uses a connected AF_UNIX socket pair inherited as stdin and stdout. Each restart creates a fresh channel. The endpoint is owned by the FrameShift parent process.

| Logical action | Application representation |
| --- | --- |
| Overlay.Start, Overlay.Stop, Overlay.Restart | tactical_hud_action with start, test, stop or restart |
| Overlay.GetStatus | tactical_hud_status |
| Overlay.EmergencyHide | tactical_hud_action with hide, or resume for explicit recovery |
| Overlay.SetMode | Validated requested mode and resolved presentation |
| Overlay.SetVisibility | Validated visibility preferences, gated by Rust |
| Overlay.SetLayout, Overlay.SetScale, Overlay.SetOpacity, Overlay.SetTheme | Validated version 1 configuration and regenerated presentation |
| Overlay.ShowNotification, Overlay.ClearNotifications | Fixture event and regenerated scene. Reset clears notices and history |
| Overlay.UpdateTelemetry | Fixture event reduction for panels. The existing watcher supplies live visibility |
| Overlay.ResetLayout | Restores an activity layout or all HUD defaults |

Representative JSON at the Tauri and fixture boundaries:

    {"action":"start"}
    {"action":"hide"}
    {"version":1,"enabled":false,"mode":"mining","notificationSeconds":5}
    {"seq":12,"at":1760000000000,"type":"menu","value":6}

The native transport uses newline-terminated UTF-8 records with tab-separated fields. Command lines have an ID in increasing order and at most 16,384 bytes excluding the newline. The helper validates versions, command names, finite bounded geometry, string lengths, at most eight cards and up to 12 rows per card.

    HUD  1  id  Frame  test  permitted  allowInactive  expectedProcessStartMs  monitor  emergencyChord  cardCount  card…
    HUD  1  id  Stop
    READY  1  rendererName
    ACK  1  id  ok-or-error
    STATUS  1  detected  focused  minimized  shown  windowInstance  gameStartMs  frameMs  presentsPerSecond  memoryMiB  reason  hotkeyReady
    EMERGENCY  1
    ERROR  1  reason

Each card carries x, y, width, height, font, border and glow, then accent, text and background as decimal unsigned RRGGBBAA, an expiry in epoch milliseconds (0 for persistent cards), title, row count and rows. The game session is bound to expectedProcessStartMs. In desktop test mode this field is zero.

The parent refreshes valid frames about every 350 ms. The helper hides and exits around 1.6 seconds after a lost heartbeat or when its input closes. The supervisor checks handshake, status and ACK timeouts. On shutdown it sends Stop and terminates the child if the bounded grace period expires.
