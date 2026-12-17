# Localization Preview artifacts

The L8 local Windows candidate uses the application and package sources recorded at `2550d65d04cb88b3787f02e00aa7dd629e2596c3` on Windows 11 x64. CI receipts record the checked-out Git source commit for each private runner package. [Delivery report](LOCALIZATION_PHASE_L8_REPORT.md)

| Platform | Version | Format | Build and installation status |
| --- | --- | --- | --- |
| Windows x64 | 2.0.0-rc.1 | NSIS | Local build and extracted runtime verified. Installer lifecycle pending. |
| Linux x86-64 | 2.0.0-rc.1 | DEB | Built, inspected and installed on Ubuntu 22.04. Started under Xvfb with a fresh Preview database. |
| Linux x86-64 | 2.0.0-rc.1 | RPM | Built and extracted on Ubuntu 22.04. Notice bytes and packaged HUD contents verified. |
| Linux x86-64 | 2.0.0-rc.1 | AppImage | Built and extracted on Ubuntu 22.04. Notice bytes and packaged HUD self-test verified. |

The installer and `windows-artifact.json` receipt are under `.tools/preview/delivery/Localization-L8/`. The local download is named `FrameShift-2.0-Preview-windows-x64.exe`. It was built on 8 December 2026 at 08:30 UTC, is 69,524,423 bytes and is unsigned. SHA-256 is `73bbf3aca615b0d7aa9a5b4c2d9541ea90ca4f50e5c3294f27cb4b883dd619f1`. The receipt also records the original NSIS build filename. Use Voice library to provision the verified runtime and model with the bundled styles.

The private Windows runner built `FrameShift-Command-Preview-windows-x64.exe` from `817efb3e1424e25b42b9bd5f068131ccae8e9a3a` at 09:01 UTC on Windows x64 `win25-vs2026`. The unsigned installer is 69,527,814 bytes. The downloaded ZIP and installer matched their recorded SHA-256 hashes. Installer SHA-256 is `358e01f542f1eb9ea090e23488c2a5bb3b5e80fe75755cab374856c8ae3df8da`. [Private Windows artifact](https://github.com/Domo1702/frameshift-command/actions/runs/48022623754/artifacts/16151613592)

The private Ubuntu 22.04 x86-64 runner built the unsigned Linux packages from `b870773a3596b2cea85240e27fae194821a1699c` at 13:35 UTC on 8 December 2026. The ZIP and machine-readable manifest are under `.tools/preview/delivery/Localization-L8/` as `FrameShift-2.0-Preview-linux-x86_64.zip` and `linux-artifacts.json`. The renamed ZIP retains GitHub's SHA-256 `2eff04bef3f23ee8342c78809a8d521e19ec26eeacef8da39b29b7d1aa712381` and the original package entries listed below. Use Voice library to provision the verified runtime and model. [Private Linux artifacts](https://github.com/Domo1702/frameshift-command/actions/runs/48068148994/artifacts/16173415941)

| Linux artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `FrameShift-Command-Preview-linux-x86_64.deb` | 72,567,534 | `1eb3fa45f8d3927388ccd76da4643382343ee75ac600ea9b2f1e8aeb59c480d1` |
| `FrameShift-Command-Preview-linux-x86_64.rpm` | 72,568,654 | `305fe6e4b98c262debbadb2a262810122a9f6c6107efdd3a2c2a16168aab1799` |
| `FrameShift-Command-Preview-linux-x86_64.AppImage` | 150,059,512 | `cea2ceda296a13623beff0ccdf0623b9668727491eea444ebd4330f07385c801` |

The private artifacts use three-day retention. Installation and native acceptance results are listed by scenario. [Installer validation](LOCALIZATION_INSTALLER_VALIDATION.md)
