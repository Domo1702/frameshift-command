# Native notification and window surfaces

FrameShift has an in-app notification manager and an app-owned Discovery
game notification window. The audited application has no Windows Action
Center, Linux notification daemon delivery, application tray, or custom
application menu. The main-window close path exits the session. These
surfaces are outside the existing delivery architecture.

The Discovery window reads the same presentation event and locale revision
as the main webview. Rust owns the game-window visibility, the ready/ack
handshake and timeout. The native window caption comes from the shared
overlay resources. Carrier, Navigation, Surface and Exobiology captions
use the same lookup. Platform-owned controls remain in the operating
system language. Windows renderer failure captions and the existing
platform backend diagnostic strings are remaining app-owned exceptions.

The game notification overlay has its existing Windows delivery limits.
A native packaged WebView check verifies the app's window and locale
boundary. Physical game focus and Linux native checks are separate
acceptance tasks.
