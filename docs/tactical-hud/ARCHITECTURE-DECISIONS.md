# Tactical HUD Phase 0 architecture decisions

## Base and application boundary

The private source repository is Domo1702/frameshift-command. This checkout uses preview because AGENTS.md identifies it as the integrated development channel. Baseline tests ran at d2011890e42fa242d7e52cfdf643e421b32a0cbb. The feature branch was fast-forwarded to current preview tip 07322b07a182a9ca11ccbf521119fa9cff69dd86 after confirming the only upstream change added Linux bundle configuration and icons. The brief explicitly requests feature/tactical-hud-prototype. The separate Elite Intel integration branch is outside the changes. Its development documentation describes an acknowledged local WebSocket registration and a narrow page-opening tool. Phase 0 adds no Elite Intel tool or server.

The application is React and TypeScript under Vite, with a Tauri 2 and Rust host. The host already watches the configured journal directory, validates companion files, and persists preferences in SQLite. Tactical HUD consumes a narrow live visibility projection from the journal host and keeps labelled simulation in its own controller. The user can opt in through Settings. The helper ships with the existing application.

## Rendering, protocol and packaging

The browser and native process consume the same bounded presentation model. The browser adds original cockpit illustrations and pointer/keyboard editing. The C++20 helper draws the presentation without a browser or game render hook. The platform backends own window tracking, compositor drawing and keyboard registration. The scene schema holds normalized geometry, typography and colours so a future compositor backend can reuse it.

The Windows feasibility target is DirectComposition with a premultiplied DXGI swap chain and Direct2D/DirectWrite on D3D11. Linux targets a composited X11 session, a GLX RGBA visual and an empty Shape input region. A proof mode draws a synthetic frame. Packaged use requires a parent-owned local channel and a heartbeat. Windows uses parent-inherited private pipes. Linux uses a connected AF_UNIX socket pair passed through child descriptors. Neither requires a rendezvous endpoint. Renderer restart opens a fresh channel.

Preview ships NSIS from scripts/build-preview.ps1. The current preview tip supplies Linux bundle configuration and icons. The HUD Linux packaging entry point uses those icons and builds the internal .deb under the existing Preview identity. Phase 0 distribution is private and internal.

## Baseline

The frontend production build passed. Unit testing passed 764 of 765 tests. The existing combat ship geometry fixture failed a SHA-256 assertion. Native and browser results are recorded in the completion report once collected.

The Windows SDK and MSVC toolchain are available from a workstation backup. This workstation has no installed WSL environment.
