# Install FrameShift on Linux

Use the approved x86-64 package for your distribution. The project builds DEB, RPM and AppImage formats. Native desktop acceptance is still tracked per distribution and display server. [Platform matrix](localization/LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md)

1. Install the DEB or RPM with the distribution’s package manager. For AppImage, grant execute permission and start the file from your file manager. Use the distribution’s supported FUSE setup if needed. FrameShift needs WebKitGTK 4.1 and GTK 3 for its desktop webview, plus the relevant graphics and X11 libraries for the native HUD. The Preview DEB and RPM declare their dependencies.
2. Launch FrameShift and choose the detected Steam or Proton journal folder. If discovery misses it, browse to the game’s Proton prefix under `steamapps/compatdata/359320` and select the Windows profile’s **Saved Games/Frontier Developments/Elite Dangerous** folder in **Settings → Journal Connection**.
3. Select the app and speech languages under **Settings → Language & Voice**. Install or import the pinned Linux runtime and model in **Voice library**. Confirm that the desktop’s default audio output works and try a voice sample.
4. Configure the overlay and popups under Settings. X11 foreground, transparency and click-through behavior depend on the window manager and compositor. Wayland and XWayland game-focus and stacking behavior still need native acceptance. The dedicated FrameShift notification window provides its own presentation.
5. Back up the profile before updating. Install a replacement package from the same channel and retain the application data directory. Preview storage is separate from stable, and the Linux packages use manual updates.

Use the catalogs and local journal offline. Supertonic requires the verified pack to be present first. Package launch problems usually require checking WebKitGTK, GTK and FUSE for the distribution. Check the application’s audio device and pack availability for silent output. [Voice setup](local-ai-voices.md) · [Troubleshooting](localization/LOCALIZATION_TROUBLESHOOTING.md) · [Installer acceptance](localization/LOCALIZATION_INSTALLER_VALIDATION.md)
