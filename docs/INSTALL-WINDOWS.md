# Install FrameShift on Windows

FrameShift uses x64 NSIS and Microsoft Edge WebView2. The public download links refer to the current stable release. The private 2.0.0 Preview has a separate app name and data location. [Downloads](../README.md#install-and-connect) · [Preview channel](PREVIEW.md)

1. Close FrameShift and run the matching setup executable from the approved channel. If WebView2 is missing, install it before first launch. Some installers may need internet access to obtain WebView2.
2. Launch FrameShift, select your Commander and connect the detected journal. To select a folder manually, use **Settings → Journal Connection → Journal folder → Browse → Import & watch**. Most Windows installs use `%USERPROFILE%\Saved Games\Frontier Developments\Elite Dangerous`.
3. Use **Settings → Language & Voice** to set the interface language independently of speech. Open the **Voice library** to install or import the verified runtime and model. Select a voice and available audio output, then run its sample.
4. Configure popups and Tactical HUD in **Settings → Notifications** and the overlay settings. Check the game display mode, scale and click-through controls with the Preview guide. The FrameShift notification window is separate from Windows toast delivery.
5. Before updating, close the app and use its backup tools to preserve settings and history. Update within the same channel and identity. Preview and stable profiles are separate.

Catalogue and journal use work offline. Provision WebView2 and the Supertonic pack before a disconnected session. If a voice sample fails, check model integrity, the output choice and the application’s audio mixer. For an empty timeline, verify the journal folder and Commander. [Voice setup](local-ai-voices.md) · [Troubleshooting](localization/LOCALIZATION_TROUBLESHOOTING.md) · [Installer acceptance](localization/LOCALIZATION_INSTALLER_VALIDATION.md)
