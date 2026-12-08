# Localization Preview artifacts

The L8 local Windows candidate uses the application and package sources recorded at `2550d65d04cb88b3787f02e00aa7dd629e2596c3` on Windows 11 x64. CI receipts record the checked-out Git source commit for each private runner package. [Delivery report](LOCALIZATION_PHASE_L8_REPORT.md)

| Platform | Version | Format | Build and installation status |
| --- | --- | --- | --- |
| Windows x64 | 2.0.0-rc.1 | NSIS | Local build and extracted runtime verified. Installer lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | DEB | Private Ubuntu build workflow. Native desktop lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | RPM | Private Ubuntu build workflow. Native desktop lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | AppImage | Private Ubuntu build workflow. Native desktop lifecycle pending. |

The installer and `windows-artifact.json` receipt are under `.tools/preview/delivery/Localization-L8/`. The installer is named `FrameShift Command Preview_2.0.0-rc.1_x64-setup.exe`. It was built on 8 December 2026 at 08:30 UTC, is 69,524,423 bytes and is unsigned. SHA-256 is `73bbf3aca615b0d7aa9a5b4c2d9541ea90ca4f50e5c3294f27cb4b883dd619f1`. Use Voice library to provision the verified runtime and model with the bundled styles.

The private Windows runner built `FrameShift-Command-Preview-windows-x64.exe` from `817efb3e1424e25b42b9bd5f068131ccae8e9a3a` at 09:01 UTC on Windows x64 `win25-vs2026`. The unsigned installer is 69,527,814 bytes. The downloaded ZIP and installer matched their recorded SHA-256 hashes. Installer SHA-256 is `358e01f542f1eb9ea090e23488c2a5bb3b5e80fe75755cab374856c8ae3df8da`. [Private Windows artifact](https://github.com/Domo1702/frameshift-command/actions/runs/48022623754/artifacts/16151613592)

The existing private workflow uploads packages together with source, checksums and metadata. Record the run/artifact ID only after verification. Installation and native acceptance are tracked separately. [Installer validation](LOCALIZATION_INSTALLER_VALIDATION.md)
