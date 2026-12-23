# Cockpit mirror for Windows SteamVR

Windows x64 Preview uses SteamVR and the Windows SDK capture path. Physical headset acceptance is pending.

1. Start SteamVR and Elite Dangerous. Leave FrameShift open. In Settings → Tactical HUD, enable the HUD
   and select VR only, Automatic or Desktop and VR under Virtual reality.
2. Enter the ship or fighter and return to gameplay HUD. Look forward in your normal seat and capture
   the seated reference, with the button or by saying "capture my seat position" to
   [Elite Intel](../ELITE-INTEL.md#seat-position). The HUD cards and mirror use this fixed origin. Older head-relative layouts
   load with their panel positions preserved and seated anchoring enabled.
3. Enable the cockpit mirror. Leave **Show alongside Tactical HUD panels** checked to keep the cards.
   Open **Mirror placement** and choose a preset, then adjust the eight sliders or numeric fields.
   Positive coordinates move right, up and forward in metres. Facing, tilt and roll are independent.
   The right console preset restores the initial pose. Check for instrument overlap before flying.
   Changes save automatically. Named VR profiles and exported layouts include the pose.
4. Choose **Show mirror**, assign a global toggle shortcut, or say "show the mirror" with
   [Elite Intel](../ELITE-INTEL.md#vr-cockpit-mirror) connected. Open a side panel, then close it.
   With cockpit panel suppression enabled the mirror hides and returns. Hide during suppression cancels
   the return. The mirror ignores hyperspace suppression. Emergency hide requires resume and a fresh Show.
5. After a reference reset, headset disconnect, helper restart or new flight, check calibration and Show again.

Only the verified main window is captured, including in-app dialogs and any private content. Windows
may draw a capture border. Detached windows and native popups are outside the tested scope.
Use existing Elite Intel navigation to change pages. The mirror accepts no input.

Capture uses the SteamVR adapter and limits submissions to 30 FPS. A quiet window keeps its last texture.
Minimising, losing eligibility or changing size clears it. Recovery waits for a new frame. The mirror
status is independent of the card status. A silent capture freeze with a responsive window can look like
static content. Hide and show again if page changes stop appearing. External camera and some menu transitions
may be indistinguishable from the cockpit in telemetry.

## Physical acceptance checklist

Record headset, connection, Elite launch path, SteamVR version, GPU and driver. Compare game frame times,
dropped frames, text clarity and navigation delay with the feature disabled, visible and hidden.

- Cover FrameShift completely with Elite. Switch pages using existing voice navigation. Check scrolling,
  animated content, high DPI, resizing, minimising and restoring. Check for stale frames or focus changes.
- Turn your head, open the dashboard, recenter, disconnect and restart SteamVR. Verify fresh calibration.
- Enable hyperspace suppression. Verify a live jump, a second jump hidden by shortcut, and map suppression
  with and without a hide request. Try the emergency shortcut during capture.
- Switch to another VR scene, exit Elite, try a replay and enter excluded vehicles. Verify no mirror.
- Check normal HUD output with mirror mode off. Record external camera and native popup limitations.
