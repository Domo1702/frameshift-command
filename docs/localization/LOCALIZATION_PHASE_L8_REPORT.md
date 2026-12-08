# Phase L8 · Localization maintenance and delivery

FrameShift Command’s private source is `Domo1702/frameshift-command`. Phase L8 started on `2.0.0` at `35d0a4955bf10ef45fe82a851173fd4ece3cd43c` with the L0–L7 localization work in the working tree. A fresh fetch showed zero branch divergence. GitHub reported no classic branch protection or active branch rules for `2.0.0`. The private stable branch is protected.

The new npm commands extend the existing language-pack validation, terminology audit and release workflows. The contribution tests cover stable export, target plural forms, real review patches, stale source and translation conflicts, malformed UTF-8/duplicate keys, markup and interpolation rejection. The reviewed-key register starts with no native approvals. Hardcoded copy gating covers six narrow, recorded baseline occurrences and reports less-certain TS and native findings separately.

| Test or gate | Evidence |
| --- | --- |
| Translation structure | 3,946 complete semantic messages in each pack. Six speech catalogues have 123 strings each. No missing or invalid values or obsolete keys. |
| Hardcoded copy and terms | No new blocking literals. 290 frontend and 480 native inventory candidates. No unused generated-key candidates. Terminology provenance checks passed. |
| Node packet tests | 3 passed. The generated patch passed `git apply --check` and left the checkout catalogues untouched. |
| Dependency, compile and lint | npm audit found zero vulnerabilities. TypeScript, ESLint, production and Preview Vite builds passed. Vite reported existing large chunks. |
| Frontend tests | 4,520 passed across 123 Vitest files. Includes localization, route, journal-facing UI and gameplay presentation coverage. |
| Browser tests | Initial full Edge run reported 274 passes with two timing failures. Both cases passed four consecutive isolated repeats each. |
| Rust and Clippy | 440 passed, 13 ignored with all features. Rustfmt and Clippy with warnings denied passed. |
| Native Windows Preview | All 36 language pairs passed. Journal remained unchanged and locale settings survived restart. NSIS payload included all four verified notices and its HUD helper passed the self-test. |
| Real Supertonic | 18 valid WAVs, three per locale, on the pinned Windows pack. All six default samples reached playback completion. Corrupt cached WAV regenerated and language change cancelled active playback. |
| Signing and publication | Local NSIS package is unsigned. Preview runs on the private channel with its separate data identity. |
| Open manual gates | Native-speaker review, physical game overlays and device loss, network-isolated desktop run, full installer lifecycle, Linux native audio and compositor coverage. |

L8 reuses the L7 synthetic journal and isolated profile procedures. The local speech sweep used two CPU threads, ten diffusion steps, speaker 0 and speed 0.85. Elapsed process-to-WAV time was 1.52–3.45 seconds and WAV lengths were 2.02–8.13 seconds. The native Windows harness saw its first application state in about 1.51 seconds on the same host. These observations establish a reference run rather than CI timing thresholds.

The test and build evidence is under `%TEMP%/frameshift-l8`. Start with `native-delivery.json`, `native-playback-final.json`, `inference/speech-inference.json`, `windows-artifact.json`, `rust-tests.log`, `clippy.log`, `vitest.log` and `playwright.log`. The tracked change inventory comes from the reviewed commit diff. The branch and artifact evidence is updated from observed delivery and build receipts. [Artifacts](LOCALIZATION_ARTIFACT_MANIFEST.md) · [Readiness](LOCALIZATION_RELEASE_READINESS.md) · [Project report](LOCALIZATION_FINAL_PROJECT_REPORT.md)
