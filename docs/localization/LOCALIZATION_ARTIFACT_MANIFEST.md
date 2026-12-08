# Localization Preview artifacts

The L8 local Windows candidate is built on Windows 11 x64 using the private `2.0.0` working tree. CI receipts record the exact Git source commit for packages produced on private runners. The local build’s source base and current validation are in the [delivery report](LOCALIZATION_PHASE_L8_REPORT.md).

| Platform | Version | Format | Build and installation status |
| --- | --- | --- | --- |
| Windows x64 | 2.0.0-rc.1 | NSIS | Local build and extracted runtime verified. Installer lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | DEB | Private Ubuntu build workflow. Native desktop lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | RPM | Private Ubuntu build workflow. Native desktop lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | AppImage | Private Ubuntu build workflow. Native desktop lifecycle pending. |

The Windows local receipt is under `%TEMP%/frameshift-l8/windows-artifact-final.json`. The installer is under `.tools/preview/delivery/Localization-L8/FrameShift Command Preview_2.0.0-rc.1_x64-setup.exe`. It was built on 8 December 2026 at 08:30 UTC, is 69,524,423 bytes and is unsigned. SHA-256 is `73bbf3aca615b0d7aa9a5b4c2d9541ea90ca4f50e5c3294f27cb4b883dd619f1`. Use Voice library to provision the verified runtime and model with the bundled styles.

The existing private workflow uploads packages together with source, checksums and metadata. Record the run/artifact ID only after verification. Installation and native acceptance are tracked separately. [Installer validation](LOCALIZATION_INSTALLER_VALIDATION.md)
