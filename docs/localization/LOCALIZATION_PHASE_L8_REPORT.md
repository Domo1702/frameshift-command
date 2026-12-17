# Phase L8 · Localization maintenance and delivery

FrameShift Command’s private source is `Domo1702/frameshift-command`. Phase L8 started on `2.0.0` at `35d0a4955bf10ef45fe82a851173fd4ece3cd43c` with the L0–L7 localization work in the working tree. A fresh fetch showed zero branch divergence. GitHub reported no classic branch protection or active branch rules for `2.0.0`. The private stable branch is protected.

The implementation commit is `2550d65d04cb88b3787f02e00aa7dd629e2596c3`, with 214 added and 165 modified files across the preserved L0–L7 work and Phase L8. This is the source revision for the local installer app and its catalogs. The records below include checks on that payload.

The new npm commands extend the existing language-pack validation, terminology audit and release workflows. The contribution tests cover stable export, target plural forms, real review patches, stale source and translation conflicts, malformed UTF-8/duplicate keys, markup and interpolation rejection. The reviewed-key register starts with no native approvals. Hardcoded copy gating covers six narrow, recorded baseline occurrences and reports less-certain TS and native findings separately.

| Test or gate | Evidence |
| --- | --- |
| Translation structure | 3,946 complete semantic messages in each pack. Six speech catalogues have 123 strings each. No missing or invalid values or obsolete keys. |
| Hardcoded copy and terms | No new blocking literals. 290 frontend and 480 native inventory candidates. No unused generated-key candidates. Terminology provenance checks passed. |
| Node tooling tests | Four groups passed, including translation packet exchange and Cyrillic JSX detection. The generated patch passed `git apply --check` and left the checkout catalogues untouched. |
| Dependency, compile and lint | npm audit found zero vulnerabilities. TypeScript, ESLint, production and Preview Vite builds passed. Vite reported existing large chunks. |
| Frontend tests | 4,520 passed across 123 Vitest files. Includes localization, route, journal-facing UI and gameplay presentation coverage. |
| Browser tests | All 276 passed in the full Edge run with a dedicated Vite server and development reloads disabled. Earlier runs reported 274 and 273 passes with intermittent timing and page reload failures. |
| Rust and Clippy | 440 passed, 13 ignored with all features. Rustfmt and Clippy with warnings denied passed. |
| Native Windows Preview | All 36 language pairs passed on the final extracted payload. Journal remained unchanged and locale settings survived restart. NSIS payload included all four verified notices and its HUD helper passed the self-test. |
| Data and upgrade | Previous Preview executable to final extracted executable on a disposable profile. Preserved 11 journal events, one checkpoint, original journal bytes, Commander data and preferences. Backup passed SQLite integrity check. |
| Real Supertonic | Final extracted payload generated 18 valid WAVs, three per locale, on the pinned Windows pack. All six default samples reached playback completion in the earlier L8 run. Corrupt cached WAV regenerated and language change cancelled active playback. |
| Signing and publication | Local NSIS package is unsigned. Preview runs on the private channel with its separate data identity. |
| Open manual gates | Native-speaker review, physical game overlays and device loss, network-isolated desktop run, full installer lifecycle, Linux native audio and compositor coverage. |

L8 reuses the L7 synthetic journal and isolated profile procedures. The local speech sweep used two CPU threads, ten inference steps, speaker 0 and speed 0.85. Final process-to-WAV time was 1.10–2.30 seconds and WAV lengths were 2.02–8.13 seconds. The earlier native Windows harness saw its first application state in about 1.51 seconds on the same host. These observations establish a reference run for comparisons on matching hardware.

The test and build evidence is under `%TEMP%/frameshift-l8`. Start with `native-delivery.json`, `native-playback-final.json`, `inference/speech-inference.json`, `windows-artifact.json`, `rust-tests.log`, `clippy.log`, `vitest.log` and `playwright.log`. The tracked change inventory comes from the reviewed commit diff. The branch and artifact evidence is updated from observed delivery and build receipts. [Artifacts](LOCALIZATION_ARTIFACT_MANIFEST.md) · [Readiness](LOCALIZATION_RELEASE_READINESS.md) · [Project report](LOCALIZATION_FINAL_PROJECT_REPORT.md)

## Private repository delivery

The first fast-forward delivered `2550d65` and `817efb3` from `35d0a49` to `origin/2.0.0`. The branch verified at `817efb3e1424e25b42b9bd5f068131ccae8e9a3a` with zero divergence and a clean working tree. GitHub produced a private Windows installer. Windows checks, Linux Rust and browser checks passed. The frontend runner exhausted the default Node heap during ESLint. Linux generated all three packages and passed 442 Rust tests with 14 ignored before package inspection exited after the DEB notice check. The follow-up gives ESLint a larger heap and inspects RPMs with libarchive. [Windows installer run](https://github.com/Domo1702/frameshift-command/actions/runs/48022623754) · [Initial checks](https://github.com/Domo1702/frameshift-command/actions/runs/48022623679) · [Initial Linux run](https://github.com/Domo1702/frameshift-command/actions/runs/48022680237)

The CI correction `b870773a3596b2cea85240e27fae194821a1699c` fast-forwarded to private `origin/2.0.0` with zero divergence and a clean checkout. The private stable branch still pointed to `a061c16542d9ccfa9dca69ef908ee4194c57d2b9`. The corrected Checks run passed frontend validation, 276 browser tests and 442 Linux Rust tests with 14 ignored. The Ubuntu 22.04 Preview workflow rebuilt DEB, RPM and AppImage, verified four bundled notices per package, installed and started the DEB under Xvfb with a fresh SQLite database, and uploaded the packages privately. The downloaded archive and each package matched their recorded SHA-256. [Passing Checks run](https://github.com/Domo1702/frameshift-command/actions/runs/48068097228) · [Passing Linux workflow](https://github.com/Domo1702/frameshift-command/actions/runs/48068148994) · [Windows checks](https://github.com/Domo1702/frameshift-command/actions/runs/48022623577) · [Artifact manifest](LOCALIZATION_ARTIFACT_MANIFEST.md)

## Final verdicts

| Area | Result |
| --- | --- |
| Localization development | Delivered. Catalogue, terminology, speech and translation exchange gates passed across the supported registry. |
| Installer and package readiness | Partially verified. All four builds and packaged resources are verified. The Windows extracted runtime and Linux DEB reference smoke tests passed. Interactive installer lifecycle, Linux audio and physical overlays still need acceptance. |
| Repository delivery | Pushed and verified on the private development branch. |
| Public-release readiness | Blocked by outstanding native and linguistic evidence. Release approval remains manual. |
