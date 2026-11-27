# FrameShift Command v0.12.4

Closing the main window now requests application exit. This stops journal monitoring and voice playback, closes the overlay windows, and disconnects the Elite Intel socket. Closing an overlay on its own still leaves the main app available.

The Elite Intel contribution adds named tabs to Materials, Commodities, Engineering, Ships & Builds, Explorer and Fleet Carrier. FrameShift confirms success when the requested tab appears. The opt-in local connection continues to support page-only commands.

[Integration guide](ELITE-INTEL.md) · [Windows installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.12.4)

## Verification

All 765 frontend tests passed. A packaged Windows test sent the native close action to the Fleet Carrier overlay and confirmed the main app and socket stayed active. Closing the main window then ended the process and disconnected the socket despite the remaining overlay windows. The packaged test also opened Manufactured Materials, confirmed that the tab was selected, and verified connection preferences across restart. The original updater key verified the installer and rejected a modified copy.

[Native result](release-0.12.4-native-verification.json) · [Signature verification](release-0.12.4-signature-verification.json).

Preview 0.12.4-preview.1 passed the same packaged shutdown and integration checks with its isolated profile.
