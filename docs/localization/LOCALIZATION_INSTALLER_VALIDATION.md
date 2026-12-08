# Installer and package validation

The public stable manifests retain `1.0.1`. The current combined Preview uses `2.0.0-rc.1` from `src-tauri/tauri.preview.conf.json`, with separate app identity and data paths. The current Version displayed by the Preview comes from the Preview config and build environment. Verify PE, DEB, RPM and AppImage metadata against the Preview version instead of changing stable package and updater settings.

| Test | Windows x64 | Linux x86-64 |
| --- | --- | --- |
| Build and inspect | NSIS rebuild and extraction verified against the repository notices. The packaged HUD helper passed its self-test. | Private Ubuntu workflow builds and inspects DEB, RPM and AppImage. Results are tracked in the artifact manifest. |
| Localized startup | Extracted executable passed 36 combinations in an isolated WebView and Preview profile. | Native desktop evidence pending. |
| Journals and stored data | Synthetic journal unchanged during locale tests. L8 repeated the previous-executable upgrade on the final payload, preserving 11 journal entries, one checkpoint, preferences and backup integrity. | Native package lifecycle evidence pending. |
| Inference and audio | Verified pinned archive import, six-language synthesis and Windows output completion. | Native pack initialization and playback pending. |
| Clean install, reinstall, upgrade and uninstall | NSIS registration, shortcuts, interactive upgrade and uninstall require a disposable Windows account or VM. | Test supported distributions and native desktop environments. The private runner exercises DEB installation and package inspection. |

Use synthetic journal files and disposable app, webview and audio-cache directories. Include representative old data, standard-user and admin install contexts where supported, shutdown, restart, migration failures, backup restore, and interactive game focus. Compare journal bytes and pre/post database integrity. Capture package metadata, SHA-256, notice results and signing status with the source commit. [Artifacts](LOCALIZATION_ARTIFACT_MANIFEST.md) · [Release gates](LOCALIZATION_RELEASE_GATES.md)
