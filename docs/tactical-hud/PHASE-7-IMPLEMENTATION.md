# Tactical HUD Phase 7 Native VR

Open **Settings → Tactical HUD → Virtual reality**. Start SteamVR yourself and then start the Tactical HUD. **Desktop only** is the default. Choose **VR only**, **Automatic**, **Desktop and VR**, or **Disabled**. Automatic keeps the desktop overlay until SteamVR reports the same scene process that the existing game tracker identified. VR only stays hidden when the runtime, headset, tracking or game scene is unavailable.

The spatial preview works on a desktop with no headset. It shows approximate yaw and pitch, the clear central zone and the enabled support, notification and information panels. Select a panel to adjust angular width, depth, roll and opacity. Change the clear zone if the native instruments need more space. Save the layout under a name to keep a cockpit-specific profile. Up to six profiles fit in the existing settings. Export or import a versioned VR layout JSON file to move it between installations.

For in-headset setup, choose a VR target, enable the HUD and select **Show calibration panels**. The test uses demo textures and runs only with a blank SteamVR scene or a verified Elite Dangerous scene. To anchor the panels to the cockpit, choose **Calibrated seated reference** and capture while looking forward in the normal seating position. Recenter, disconnect and helper restart invalidate that reference. The calibration stays in the renderer and never changes SteamVR's global room setup. **Return to gameplay HUD** leaves calibration preview. Emergency hide and explicit resume apply to both outputs.

## Architecture and visibility

The existing production scene is the single source of artwork and expiry. The helper maps its left and right panels, selected transient and optional bottom strip to independent OpenVR overlay handles. Mining, Exobiology, Combat and Adaptive HUD supply their existing cards. VR uses the same notification and speech engine, so selecting two outputs does not produce a second alert or change an activity session. In-headset controls from Elite Intel still require the matched peer contract. The local **Select desktop or VR presentation** action and VR status are available through the existing console. [Elite Intel contract](../ELITE-INTEL.md)

The Rust supervisor sends the VR gate in addition to the desktop gate. It applies the existing read-only telemetry, menu, session, and emergency policies. The Windows/X11 helper must identify a game window with the same process ID that OpenVR reports as the current scene. VR can remain eligible when the desktop mirror lacks focus. Unknown process mappings, another app, a minimized window, invalid headset tracking and the SteamVR dashboard suppress the in-headset overlay. Exterior on-foot gameplay stays suppressed in VR because Odyssey can switch to a flat virtual screen while retaining the same process ID. The inherited channel retains its 1.6-second heartbeat timeout. The helper has no controller or game input bindings. [Visibility rules](VISIBILITY-RULES.md) · [IPC](OVERLAY-IPC-PROTOCOL.md)

OpenVR transforms use right-handed metres with negative Z forward and row-major 3×4 matrices. Head-relative transforms are derived from yaw and pitch. A seated transform multiplies the captured headset pose by the canonical local panel transform each time. Panel width uses `2 × distance × tan(angular width / 2)`. The helper rejects central intersections and overlapping angular bounds using actual tile dimensions. The preview uses approximate aspect ratios and has no cockpit geometry.

## SDK and texture path

Windows and Linux use the Valve OpenVR 2.15.6 x86-64 loader, loaded only from beside the helper when VR is selected. SteamVR registration and an active server are required before overlay initialization. The pinned SDK is commit `0924064316de3effbcd1acf1e309182a2deb1c05`. Full BSD-3-Clause notices travel with the loader. No SteamVR runtime or drivers are bundled. [SDK release](https://github.com/ValveSoftware/openvr/releases/tag/v2.15.6) · [Pinned header](https://github.com/ValveSoftware/openvr/blob/0924064316de3effbcd1acf1e309182a2deb1c05/headers/openvr.h) · [Licensing](LICENSING.md)

The first experimental backend uses Valve's independent `IVROverlay::SetOverlayRaw` path on both platforms. It converts the existing premultiplied BGRA tile to straight RGBA8 and submits the tile with gamma colour space. The helper creates at most four input-disabled compositor handles. It uploads only changed artwork and clears the handles on teardown. Desktop still uses D3D11/DirectComposition on Windows and GLX/X11 on Linux. Direct GPU texture submission, explicit multi-GPU handling, independent VR typography/quality controls and compositor timing beyond texture upload are future acceptance work. [Valve IVROverlay](https://github.com/ValveSoftware/openvr/wiki/IVROverlay_Overview)

## Compatibility and acceptance

The completion report records the verified package behavior, test results and remaining headset checks. [Phase 7 completion report](PHASE-7-COMPLETION-REPORT.md)

| Environment | Classification |
| --- | --- |
| Windows x64, registered SteamVR, SteamVR-compatible headset | Experimental. Native loader and no-runtime/idle behavior can be tested without a headset. Verify colour, alpha, tracking and teardown in the headset. |
| Linux x86-64 with X11 or qualifying XWayland and native SteamVR | Experimental. Exact scene PID matching across Proton remains a live acceptance check. |
| Linux VR without a usable X11 game tracker | Unsupported by this helper. |
| Standalone headsets, unverified runtime paths, or unsupported translation layers | Unsupported or untested, depending on capabilities. |
| Direct OpenXR | Deferred. The registry describes an overlay extension, but a separate OpenXR session alone does not establish access to a game's compositor. |

Headset family names are not capability claims. Verify Windows SteamVR and Linux/Proton separately with the actual headset, GPU, graphics driver, window visibility and compositor. Confirm startup and teardown, separate panel placement, exclusion of the reticle and instruments, seated recenter, dashboard and map suppression, removal on headset loss, emergency hide and fallback. Test Mining, Exobiology and Combat changes before recording comfortable angles or real render performance. [SteamVR for Linux](https://github.com/ValveSoftware/SteamVR-for-Linux) · [Khronos overlay extension](https://registry.khronos.org/OpenXR/specs/1.0/man/html/XR_EXTX_overlay.html)

### Physical acceptance

Record the headset, SteamVR version, game mode, GPU, driver and display session for each run. Include the Proton version and the X11 or XWayland window mapping on Linux.

| Test | Expected observation |
| --- | --- |
| Start with Desktop only, then select VR only with tracking and a verified game scene | Native panels appear in the headset. The desktop output is suppressed. Text, transparency and per-panel placement are legible at normal viewing distance. |
| Try head-relative placement, then capture the seated reference | The first layout follows the headset. The seated panels stay at the captured location when the pilot looks around. Recenter clears the seated reference. |
| Enter a map or menu, open the SteamVR dashboard, lose tracking, and switch to an unrelated VR scene | Gameplay panels hide in each case and only reappear once the game and runtime meet the visibility conditions again. |
| Trigger Emergency hide, then change target or enter calibration | Both outputs stay hidden until Resume HUD is used. |
| Exercise Mining, Exobiology and Combat, including a manual lock and a defensive interruption | The activity panels follow the authoritative HUD mode. Verify glance readability, expiry of transient cards and a single speech announcement for each event in Desktop and VR mode. |
| Stop or restart SteamVR and the native helper while Automatic is selected | Stale headset panels clear. Desktop resumes while the allowed game is visible and the VR scene is unavailable. Restarting requires a new seated capture. |
| Run a representative session alongside the VR overlays normally used | Record frame pacing, dropped frames, helper resource use and any discomfort or interference with game instruments. |
