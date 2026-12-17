# Localization release gates

Use **PASS** for observed success with the exact source and environment, **FAIL** for an observed check failure, **BLOCKED** for a missing prerequisite, **NOT TESTED** for a scenario that was not exercised, and **NOT APPLICABLE** with a reason when the product has no such path.

| Gate | Required evidence |
| --- | --- |
| Catalogue and terminology integrity | Strict resource check for every registered locale, localized search tests, canonical IDs, source hashes and attribution |
| Speech architecture and templates | Code guard, Rust render and queue tests, pinned pack validation and real inference in all six locales |
| Application and gameplay regressions | Frontend, Rust and browser suites, with journal, storage, notification eligibility and priority checks |
| Package and version integrity | Source SHA, supported bundles, packaged notices, native payload checks, checksums and signing state |
| Install and migration | Isolated clean install, upgrade, reinstall and uninstall with safe settings, historical data and recovery |
| Native application acceptance | Real Windows and Linux runtime and audio, game focus across supported sessions, offline restart and representative hardware |
| Linguistic and visual quality | Speech listening, scaling and accessibility checks. Native-speaker findings and a second review of critical messages are not required for the five translations (user decision, 2026-12-09); wording problems commanders report are fixed as they arrive |
| Performance and stability | Comparable startup and inference timing, responsiveness when switching language, long-session overlay and audio checks |
| Security and governance | Dependency audit, bounded inputs, no private artifacts in Git, protected publication path and approval |

Record command, source, environment and evidence location for each run. Review the current release-readiness table before requesting manual approval. [Current results](LOCALIZATION_RELEASE_READINESS.md) · [Platform matrix](LOCALIZATION_PLATFORM_SUPPORT_MATRIX.md)
