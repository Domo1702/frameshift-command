# Localization release readiness

**Public release is blocked.** Phase L8 verified the translation and contribution gates and the Windows Preview reference run. Native Linux desktop and playback, full installer lifecycle, and linguistic review still require evidence. The five additional UI languages were released on 2026-12-08 (`readiness: "available"`), so ordinary builds show them; native-speaker review is still pending and the language setting says so.

| Gate | Status | Evidence required to change status |
| --- | --- | --- |
| Functional acceptance | NOT TESTED | Complete the module-by-locale native matrix and live gameplay scenarios |
| Translation completeness | PASS | Six resource sets pass key, value, UTF-8, placeholder and plural validation |
| Windows runtime acceptance | NOT TESTED | Reference host passed focused native checks. Cover the remaining supported Windows installs, game focus and display configurations |
| Linux runtime acceptance | BLOCKED | The Ubuntu runner launched the DEB and verified the HUD under Xvfb. Interactive X11 and Wayland desktops, native audio and physical game focus remain open |
| Overlays | NOT TESTED | Complete foreground, click-through, DPI, multi-monitor and compositor checks |
| Notifications | NOT TESTED | Confirm native popup rendering, visual delivery, actions and history in isolated native sessions |
| Supertonic inference | BLOCKED | Windows passed the 18-sample L8 corpus. Verify the pinned Linux runtime and model with the same samples |
| Audio playback | BLOCKED | Windows playback passed. Verify Linux audio backends and physical device loss and recovery |
| Offline support | NOT TESTED | Verify first start, restart, journal, overlays and sound on an isolated network after provisioning |
| Installation and upgrade | BLOCKED | Run the actual installers, reinstall and uninstall on disposable supported systems |
| Data integrity | NOT TESTED | Windows profile migration evidence is partial. Complete platform installer and interruption scenarios |
| Security | NOT TESTED | The npm audit and contribution input protections passed. Complete platform-specific runtime and signature acceptance and approve redistribution before release |
| Performance | NOT TESTED | Compare like-for-like Linux and Windows gameplay, latency and resource usage |
| Stability | NOT TESTED | Run sustained idle, mixed event, notification and speech workloads at the durations in the acceptance plan |
| Preview packaging | PASS | Windows NSIS and Linux DEB, RPM and AppImage builds passed resource checks. The Ubuntu runner installed the DEB and started it under Xvfb |
| Linguistic review | NOT TESTED | Native speakers review UI copy, terms and the real speech recordings in context |
| Maintenance tooling | PASS | Combined catalogue, terminology, JSX and speech gates passed, along with four Node tooling test groups |
| CI/CD integration | PASS | Frontend, browser, Rust and private Preview package workflows passed after the runner and packaging fixes |
| Repository delivery | PASS | Implementation and CI correction verified on private `origin/2.0.0` |
| Documentation | PASS | Translation maintenance, contribution, install, evidence and artifact guides are linked from the documentation index |

[Phase L7 report](LOCALIZATION_PHASE_L7_REPORT.md) · [Phase L8 report](LOCALIZATION_PHASE_L8_REPORT.md) · [Platform matrix](LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md) · [Documentation index](LOCALIZATION_DOCUMENTATION_INDEX.md)
