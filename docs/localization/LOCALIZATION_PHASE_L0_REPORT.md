# FrameShift 2.0.0 Phase L0 completion report

## Audit result

| Item | Finding |
| --- | --- |
| Repository and branch | The audit started on `2.0.0` at `fad41ba`, eight commits behind `origin/2.0.0`. The audit and the checkout now share the same commit, `af8c9e13b697188a60148afbf04380490bb907aa`. A GitHub comparison verified the remote tip before the local fast-forward. All 12 localization files survived the update with matching hashes. |
| Localization readiness | The app has no central application catalogue or locale resolution. Real integration points include the shared React entry and bridge, Rust-owned settings and gameplay rules, typed IPC and separate HUD, notification and voice surfaces. Most UI text and speech scripts are English. |
| Inventory | **6,715 presentation candidates/groups** across 418 scanned files, including **4,851 runtime/packaging**, **1,585 bundled JSON terminology/reference** and **279 help sections**. **3,087 further rows** are flagged for display-flow review and excluded from that total. Five CSV data groups are covered separately. The counts are static estimates with repeat/context rules and documented false-positive and false-negative risks. |
| Affected modules | Main UI/navigation, dashboard, commander and fleet, mining, exploration, exobiology, combat, engineering/HGE, markets/trade, missions/navigation, Powerplay, settings/onboarding, notifications, speech, Tauri errors/windows, webview/native/VR HUD surfaces, installers and help. |
| Reusable localization behavior | `journal_fields.rs::label`, existing canonical and `_Localised` fields, TypeScript catalog aliases and Intl/default formatters, ts-rs contracts, SQLite preferences, Rust worker and locale-sensitive WAV cache inputs. |
| Approved architecture | One versioned offline JSON tree with `en-GB` as schema and fallback. Rust owns locale resolution and revision. React uses i18next and standard Intl. Generate Rust presentation resources from the same JSON for HUD and speech. Use typed stable IDs and arguments across the existing bridge. |
| Approved dependency candidates | `i18next@27.2.4` and `react-i18next@18.0.3` are peer-compatible on paper with the audited stack. L1 validates the build, engine and peer requirements, advisories, license notices, lockfile and bundle size. A CLDR-backed Rust formatting dependency and Linux Unicode rendering dependencies are contingent on focused trials. |
| Frontend changes | Bootstrap resources before rendering each webview, add Language & Voice, stable translated labels and formatting, map game terms by ID, migrate errors and notification UI/history, and handle locale revisions without replay or duplicate rule side effects. |
| Rust changes | Add validated locale preferences through existing SQLite/Tauri boundaries, capture journal source-language provenance, expose a revisioned locale snapshot, migrate native presentations to structured arguments and retain compatibility fields. Render speech at dispatch and keep one local worker. |
| Supertonic version and support | The branch pins **Supertonic 3 INT8** and **Sherpa-ONNX 1.13.8 x64**. Upstream model and matching archive documentation confirm `en/de/fr/es/ru/pt`. FrameShift supplies `en` for current scripts. The default local folders examined had no Supertonic pack metadata, and custom roots were outside this check. Actual six-language inference and regional accent quality on a deployed FrameShift build remain unverified. |
| Speech runtime/model requirements | Explicit trusted download or offline archive import, x64 CPU runner and ONNX libraries, four quantized model components, `tts.json`, Unicode indexer and pinned voice styles. Current start is a process per uncached utterance. Preserve existing queue, profile and playback behavior where compatible with Supertonic as the sole synthesis engine. |
| Windows findings | WebView2, selected WAV output and DirectWrite make the intended path viable for validation. Legacy Windows synthesis/fallback and Elite Intel utterance forwarding must be retired later. NSIS can carry multiple installer languages, and fresh fully offline setup requires installed WebView2 or a packaging decision. |
| Linux findings | WebKitGTK, Linux x64 voice pack, desktop player fallback and X11/XWayland native HUD are present in code. The ASCII-only native HUD path blocks accented and Cyrillic text. Exact distro ABI, players, volume behavior, XWayland/VR and native acceptance remain open. |
| Settings migration | Add a versioned preference to the current SQLite `preferences` table. Existing installations without the preference start in manual `en-GB`. Fresh installations start in Follow operating system. Preserve existing notification/user settings and compatible voice choices. The existing preferences schema supports L1. |
| Terminology sources | Frontier journal/UI evidence, FrameShift's bundled references, FDevIDs, EDDI, Coriolis and Almanac offer different partial coverage. Almanac publishes a useful six-language subset with data-specific attribution and upstream restrictions. A verified redistribution-ready glossary covering all requested categories is outstanding. |
| Licensing and distribution | Review game-display text and source-specific redistribution rights, font notices if bundled, OpenRAIL-M model and custom voice provenance/obligations, Sherpa/ONNX notices and GPL phonemization components before packaging more assets. Locale packs themselves should ship with each standard app distribution. |
| Architecture and performance risks | Existing English text influences some voice eligibility, legacy histories are pre-rendered, locale changes can affect native animation, HUD fields are byte-limited, and per-utterance cold model startup may matter during gameplay. Establish six-language performance baselines and avoid any UI/journal blocking, worker duplication or unbounded reformatting. |
| Implementation sequence | L1 foundations and contract tests → L2 English extraction → L3 terminology → L4 reviewed language packs → L5 overlays/notifications → L6 local multilingual speech → L7 platform verification → L8 maintained tooling. Start Unicode and eligibility parity trials early. |
| Phase L1 readiness | Checkout and design decisions are ready. The roadmap defines the first implementation sequence and regression fixtures to write. L3–L7 retain separate gates for terminology and asset rights, native HUD Unicode, platform acceptance and speech listening tests. |

## Adopted decisions and later evidence gates

1. Use the approved catalogue and dependency candidates for L1. Default fresh installations to Follow operating system and upgrades to manual English. Keep the existing SQLite preferences and use bundled English until the preferred reviewed pack is available.
2. Use current local eligibility as the L6 baseline for Supertonic. Keep the master enable flag, category preferences and compatible voice choices. Require explicit Supertonic reassignment for unmapped Windows voices. Preserve non-speech Elite Intel features and verify both integration and announcement parity.
3. Use contemporary game observations and the existing terminology references. Consider a pinned Almanac subset only after checking per-entry provenance, native language accuracy and redistribution terms. Keep the authoritative translations versioned in private source and use reviewed, sanitized packets for any external intake.
4. Validate the existing Windows and Linux paths, including Linux X11/XWayland, against the L7 matrix before making platform-support claims. Treat OS toast delivery and post-close operation as separate features.
5. Keep explicit verified download and offline import for the pinned Supertonic assets. Consider bundling runtime and model archives only after rights and notices are resolved. Local inference, Linux text rendering and speech quality still require platform acceptance.

## Deliverables

| Document | What to review |
| --- | --- |
| [Localization audit](LOCALIZATION_AUDIT.md) | Verified baseline, ownership, database, integration and current gaps |
| [Localization architecture](LOCALIZATION_ARCHITECTURE.md) | Typed keys, offline catalogue, dependencies, shared resources and contracts |
| [String inventory](LOCALIZATION_STRING_INVENTORY.md) | Source/line, module, English copy, variables, plurality, complexity and priority |
| [Language and Voice settings](LOCALIZATION_LANGUAGE_SETTINGS.md) | Follow modes, normalization, region/format behavior, persistence and migration |
| [Terminology plan](LOCALIZATION_TERMINOLOGY_PLAN.md) | Canonical lookup, verified sources, rights and native review |
| [Supertonic architecture](LOCALIZATION_SUPERTONIC_ARCHITECTURE.md) | Current model/runtime, migration, queue, pronunciation, failure and performance |
| [Overlay and notification plan](LOCALIZATION_OVERLAY_NOTIFICATIONS.md) | Webview/native synchronization, glyphs, history and alert parity |
| [Translation guidelines](LOCALIZATION_TRANSLATION_GUIDELINES.md) | Contributor workflow, locale review, validation and pseudo-localization |
| [Cross-platform plan](LOCALIZATION_CROSS_PLATFORM_PLAN.md) | OS locale, fonts, packaging, resource and native runtime checks |
| [Test plan](LOCALIZATION_TEST_PLAN.md) | Automated, packaged, performance and native-speaker acceptance |
| [Implementation roadmap](LOCALIZATION_IMPLEMENTATION_ROADMAP.md) | L0–L8 scope, risks, acceptance, rollback and deliverables |
| This report | Readiness, decisions and limits |

The fast-forward brought in existing upstream source and packaging changes. The only local additions are the 12 localization Markdown documents. This preparation verified their links, inventory rows and source coordinates, UTF-8 encoding and the bundled voice-style hash. Node 24 and `npm.cmd` are available in the workspace. Cargo was unavailable in the current shell and standard Rust installation paths, so local Rust verification still needs a working toolchain or an existing build runner. This preparation installed no dependencies, changed no app preferences or database, and created no commit, push, build, deployment or release. Phase L1 implementation has not started.
