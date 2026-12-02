# Licensing and source inventory

Phase 0 adds no npm or Rust package. React, Zustand, Tauri, serde, serde_json, chrono, rusqlite and Lucide come from the existing lockfiles and notices.

| Item | Version or selection | Handling |
| --- | --- | --- |
| CMake | 3.31.6 used on Windows. Minimum 3.18 | Build tool |
| MSVC | 19.44.35229, toolset 14.44.35207 | Statically linked release CRT under Microsoft redistribution terms |
| Microsoft Windows SDK | 10.0.26100.0 | Graphics and window DLLs supplied by Windows |
| X.Org X11, Xext, Xrender, Xrandr | System versions determined by the distro | System dynamic dependencies, primarily MIT/X11 with individual upstream notices |
| OpenGL/GLX | System GLVND or vendor driver | Installed graphics stack |
| Fonts | Roboto Condensed upright and italic, Roboto Project Authors | Bundled OFL 1.1 in public/art/tactical-hud/skin. Installed fonts serve only as the native test fixture fallback |
| Preview illustration | Four original images generated with ImageGen | Converted into bundled local WebP |
| Overlay sprites | User-supplied artwork from the four approved mockups | Selected icons, logo, specimen and ship tiles in the HUD sprite sheet |
| Icons | Existing Lucide and FrameShift assets | Current app identity and dependency licence |

The Windows toolchain and linked system APIs were checked against Microsoft's distribution guidance and the local SDK. The Linux .deb declares system libraries. Record installed versions and distro copyright notices at Linux acceptance. [Microsoft redistribution](https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files), [X11 notices](https://gitlab.freedesktop.org/xorg/lib/libx11/-/blob/master/COPYING), [Xext notices](https://gitlab.freedesktop.org/xorg/lib/libxext/-/blob/master/COPYING), [Xrender notices](https://gitlab.freedesktop.org/xorg/lib/libxrender/-/blob/master/COPYING), [Xrandr notices](https://gitlab.freedesktop.org/xorg/lib/libxrandr/-/blob/master/COPYING), [GLVND](https://github.com/NVIDIA/libglvnd)

The published Frontier EULA restricts unauthorized game manipulation, automation and data collection. The feature uses the developer-published Journal and Status.json, process creation time, desktop window state and an independent surface. Gameplay values in Phase 0 are simulated. FrameShift is independent of Frontier. [Published Elite Dangerous EULA](https://store.steampowered.com/eula/359320_eula_0), [Frontier moderation support](https://customersupport.frontier.co.uk/hc/en-us/articles/25580652532764-Moderation-Support-Guide), [Frontier Player Journal manual](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf)

The Phase 7 helper packages the platform OpenVR 2.15.6 loader under the BSD-3-Clause license. The pinned SDK header, redistribution notice and upstream SHA-256 values are in the native source inventory. CMake installs `OPENVR-LICENSE.txt` alongside the loader. [OpenVR source inventory](../../native/tactical-hud/vendor/openvr/README.md)

## Preview illustration prompts

The built-in ImageGen tool produced four original plates. The cockpit concept figures in the technical proposal guided the separately rendered panel placement. The proposal images are documentation references.

> Original photorealistic cinematic landscape scene plate for a spaceflight application cockpit preview, 16:9. Seen from a pilot's eyes through the wide windscreen of an invented dark graphite spacecraft. Thin oblique canopy pillars near the lateral borders, subtle warm amber lighting along a very low angular console occupying only the bottom 13%, dark edge regions for application overlay panels. Film-grade detail, nuanced shadows. Render zero text, zero UI, zero holograms, zero reticles or radar, zero game assets or logos, no existing game cockpit design. Frame to keep the center clear and the area above the bottom edge free of instrument displays.

| File in public/art/tactical-hud | Prompt continuation |
| --- | --- |
| mining.webp | Sunlit metal-rich asteroid centered at mid-distance in a dense ring with smaller rocks and blue distant planetary limb. Copper and graphite color. |
| exobiology.webp | Dusky cobalt rocky planetary terrain with a small patch of original bioluminescent pale-blue mushroom flora in the lower middle distance, rugged ridge, crescent moon, violet twilight. |
| combat.webp | One angular original unmarked small spacecraft seen from behind at middle distance above a planet limb with a few orange and cyan engine trails. No text, brackets or gun sights. Warm glints and starfield. |
| notifications.webp | Peaceful normal flight above the brilliant blue limb of an ocean world with an original small orbital complex far to the right and deep blue-black negative space. |

See the bundled [third-party notices](../../THIRD-PARTY-NOTICES.txt).
