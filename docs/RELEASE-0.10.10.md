# FrameShift Command 0.10.10

FSS/DSS Exobiology game overlays contain only the body designation and supported species names. A single green compact card replaces the detailed source/verification/value content on the game screen. Full information remains in Explorer and app history. The same supported matching engine supplies names; missing conditions stay unknown and predictions do not become surface identifications. DSS refinements can notify after an FSS finding; duplicate identical DSS reports are suppressed.

Popup choices are 3, 5 and 10 seconds. Existing 8-second preferences migrate to 10. Sample collection still shows recorded progress and base/conditional-bonus estimates. Existing positioning, opacity, delivery consent, fast sampling feedback and game foreground/client bounds are retained. Native scan geometry follows the number of species, with two columns for larger lists. Journal/source footers are omitted from other game cards as well.

Validation and signed updater publication receipts are recorded below. Actual game foreground/fullscreen and physical multi-monitor checks remain manual. No installer is executed automatically. Journals are read-only.

Update using Settings → Check for updates, or close FrameShift and run the [official installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.10). Before downgrading, retain a private backup of the production data directory shown in Diagnostics, close the app and reinstall v0.10.9. Keep production and Preview data separate.

## Validation

TypeScript and both packaged Windows builds passed. Frontend: **670 passed**. Native-feature Rust: **99 passed, two ignored**. Browser: **27 passed**, with the final six scan-card checks repeated after correcting duplicate synthetic names in a test fixture. Browser renders verify body/species-only content, compact bounds, large lists, unknown values and settings persistence. Existing collection/notification regressions passed.

Packaged Preview and stable acceptance verified FSS and DSS species payloads, retained collection values/progress, expiry and switches, and a real ten-second card lifetime. The stable sample test measured Log 105 ms, Sample 109 ms, Analyse 111 ms from synthetic journal append to app popup. Actual game foreground/fullscreen timing remains unverified. Installer signature verification and tampered-installer rejection passed.

[Stable validation](release-0.10.10-validation.json) · [Native receipt](release-0.10.10-native-verification.json) · [Preview receipt](scan-species-preview-verification.json) · [Compact scan card](screenshots/scan-species/game-440-6.png). The scan-card image is the actual overlay component in a browser, not a live gameplay capture.
