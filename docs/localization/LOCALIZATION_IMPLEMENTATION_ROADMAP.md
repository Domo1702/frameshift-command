# Localization implementation roadmap

## L5 execution update

L5 implements companion captions, live Tactical HUD scene localization,
Navigation and Surface Tracker presentation changes, and optional notification
descriptors. Full language and platform acceptance remains partial.
[Implementation and open items](LOCALIZATION_PHASE_L5_REPORT.md)

Phase L0 is complete and Phase L1 is implemented in the `2.0.0` working tree based on `35d0a49`. The L1 report records the verification and open platform acceptance checks. Use incremental contract changes and observable acceptance within each phase, preserving read-only journal inputs, Preview isolation and the existing release process. Prototype native Unicode before asking reviewers to sign off HUD screenshots.

## L0 · Audit and preparation

- **Objective and scope.** Establish the repository, inventory, architecture, model capability and risk baseline for all six languages.
- **Dependencies and modules.** Audited `origin/2.0.0` snapshot, upstream model/runtime metadata and game documentation. Read React, Rust, native HUD, settings, migrations, data, docs and packaging.
- **Tasks and risks.** Trace code paths, classify strings and document compatibility. Distinguish the eight-commit checkout gap, heuristic extraction, case/locale provenance, upstream model claims and runtime test gaps.
- **Tests and acceptance.** Match paths and counts to the snapshot, check documentation coverage and verify the working tree has only L0 files. Document model capability and outstanding platform tests.
- **Rollback and deliverable.** Revert the L0 Markdown files independently. Deliver the twelve documents and review report.

## L1 · Central localization infrastructure

- **Delivered scope.** Bundled starter catalogues, typed keys, locale resolution, Language & Voice, English fallback, formatter helpers, overlay synchronization and local-only Supertonic. Multilingual inference remains in L6. [Implementation and verification](LOCALIZATION_PHASE_L1_REPORT.md)
- **Dependencies and modules.** Start from synced commit `af8c9e1` with the approved starting dependency pair. Dependency/license checks and sanitized journal probes are L1 tasks. Work through `src/main.tsx`, `src/lib/bridge.ts`, settings/store, Rust journal and preference API, preview stub and resource tooling.
- **Tasks and risks.** Validate package candidates and Rust CLDR parity, consume current SQLite table, persist one versioned preference, coordinate initial and revisioned resource loading. Capture English notification/speech identity tests where decisions inspect rendered text. Check startup latency, duplicate window owners, package/local fallback and stable bridge types.
- **Tests and acceptance.** Existing English UX, stable settings and old/unknown-value upgrade, fixture-based mode resolution, new and existing windows receive the same locale and offline boot succeeds. Package builds, strict TS typings and Rust/JS conformance pass.
- **Rollback and deliverable.** Remove bootstrap/selection and tolerate the extra preference. Leave v1 consumers able to ignore the unused key. Deliver the approved foundation and first resource/schema golden fixtures.

### L1 implementation sequence

1. Capture current English behavior before changing message rendering. Use the existing synthetic journals and voice fixtures for hull/heat and cooldown decisions, the `voice_core.rs::scripts` title checks for route updates, merits and confirmed biological signals, and deduplication through notification delivery and restart. Keep assertions on event identity, eligibility, priority, expiry and stable action IDs.
2. Verify dependency advisories, licenses, Node compatibility, strict TypeScript selector typing and bundle impact. Add bundled `en-GB` resources and establish English key/argument metadata for React and any Rust presentation slice touched by L1. Use a parity fixture before choosing a Rust CLDR dependency.
3. Implement and test locale resolution and persistence through the existing preference commands and typed bridge. Include a fresh identity, an existing database with older preferences, unavailable bundles, the two journal header spellings, invalid language values and live versus replay sources. In L1, keep uncertain journal aliases gated by fixtures and use English when a target pack has yet to ship.
4. Initialize each webview against the latest committed locale revision before first paint. Test a newly opened overlay, rapid language changes, restart, and offline loading through the normal application entry. Add the Language & Voice setting and availability state, while deferring speech delivery changes to L6.

[Approved language defaults](LOCALIZATION_LANGUAGE_SETTINGS.md) · [Current speech baseline](LOCALIZATION_SUPERTONIC_ARCHITECTURE.md) · [Regression plan](LOCALIZATION_TEST_PLAN.md)

## L2 · English string extraction

The L2 working tree delivers expanded English resources, feature presentation changes, shared English Supertonic templates and coverage tooling. Remaining indirect frontend strings and deferred native integration are listed in the [L2 report](LOCALIZATION_PHASE_L2_REPORT.md) and [candidate inventory](LOCALIZATION_HARDCODED_STRING_REPORT.md).

- **Objective and scope.** Complete the English master pack for runtime/UI, permissions, first run, visual alerts, errors, help and actions. Stage speech templates without changing current delivery.
- **Dependencies and modules.** L1. All feature views, JS presentation utilities, Rust display/status/errors, current locale-dependent formats, authored help.
- **Tasks and risks.** Review L0 candidates, migrate in feature slices, replace assembly with complete typed messages and normalize formatter use. Capture behavior before replacing any English rule inputs. Preserve IPC strings for current consumers.
- **Tests and acceptance.** English screen/copy and accessibility parity, user-facing errors actionable, hidden technical IDs unchanged, all inventory dispositions reviewed and complete baseline key validation. Unconverted compatibility fields traced and justified.
- **Rollback and deliverable.** Revert migrations by feature while preserving domain/IPC compatibility. Deliver English resources, typed keys and extraction receipts.

## L3 · Elite Dangerous terminology

The L3 working tree supplies an offline registry, the pinned EDDI resource
import, scoped journal evidence, localized presentation and search, and the
translator glossary. Review the [Phase L3 report](LOCALIZATION_PHASE_L3_REPORT.md)
for executed checks and the coverage exceptions that carry into later phases.

- **Objective and scope.** Map localized display names to canonical entities and search aliases with provenance.
- **Dependencies and modules.** L1/L2 types, source/reuse clearance, sanitized language fixtures and reviewers. Journal/DB metadata, Rust projections, bundled data, catalog, search/filter UIs.
- **Tasks and risks.** Add optional game-locale provenance, allow verified matching `_Localised` values and canonical-keyed lookups, and support localized search. Audit per-source rights, conflicting aliases, updated game IDs and legacy records lacking language.
- **Tests and acceptance.** All specified entity categories have coverage/fallback policy, matching and filtering still return canonical IDs, localized evidence is versioned, unverified values are visible in reports and approved fallbacks work.
- **Rollback and deliverable.** Disable presentation alias/dictionary resolution while retaining stored IDs and optional metadata. Deliver curated glossary and provenance/coverage report.

## L4 · Additional language packs

All five additional packs cover the English resource schema. They are
`readiness: "available"` and ship without native-speaker review (user
decision, 2026-12-09); the language setting says so and wording problems are
fixed as commanders report them. Broader platform acceptance remains open. The L5 handoff includes translated notification and
overlay templates and an inventory of remaining runtime work.
[Phase L4 report](LOCALIZATION_PHASE_L4_REPORT.md)

- **Objective and scope.** Stage German, French, Spanish, Russian and Brazilian Portuguese for application UI, help and later overlay/voice surfaces.
- **Dependencies and modules.** English schema, terminology coverage and validation available locally. Resources, translator packet and content reviewers. Full automated CI tooling lands in L8, with a temporary local validation gate from L1/L4.
- **Tasks and risks.** Commission/review translations, test plurals, expansion and placeholders, flag unsupported terms and incomplete items. Prototype the Linux Unicode fix before claiming native HUD readiness.
- **Tests and acceptance.** Each pack passes schema, format and core UI review, runs offline and has tracked per-language status. Native and spoken readiness depend on L5–L7. Unreviewed translations may be marked available only by the user's decision, as they were on 2026-12-09.
- **Rollback and deliverable.** Remove an unapproved locale from exposure while retaining the stored preference and English fallback. Deliver reviewed staged packs and progress.

## L5 · Overlays and notifications

- **Objective and scope.** Localize Tauri overlays, native HUD and discovery/operational notification paths with stable alert identity.
- **Dependencies and modules.** L1–L4 contracts/packs, Unicode renderer feasibility and native notification scope decision. `surface.rs`, companion overlays, `hud_*.rs`, HUD helper, `alert_rules.rs`, operations, notification state and UI. OS toast support requires separate scope approval if absent.
- **Tasks and risks.** Wire locale revisions, structured message events with legacy strings, Unicode-aware rendering and correct history reconstruction. Preserve animation, gate/cooldown behavior and game performance. Follow independent visual/speech settings.
- **Tests and acceptance.** Same IDs, rules, expiry and history across locale changes; no duplicate notification/sound. All overlays re-render in place, fit and render targeted scripts after Windows/Linux/VR checks where applicable. Old rows remain readable.
- **Rollback and deliverable.** Use legacy fields and existing wire properties during staged migration, retaining old history fields. Revert rendering changes independently of rule paths. Deliver localized overlays and notifications with parity receipts.

## L6 · Supertonic multilingual speech

See the [L6 report](LOCALIZATION_PHASE_L6_REPORT.md) for what was implemented and what remains open before release.

- **Objective and scope.** Land independent speech locale, speech template normalization, local-only Supertonic and queue parity.
- **Dependencies and modules.** L1–L5 message seam, exact pinned pack, verified voice/redistribution conditions, product decision on legacy route eligibility. Voice worker/core, library, audio players, voice settings, Elite Intel speech bridge and integration contract tests.
- **Tasks and risks.** Resolve one structured intent per event, map locale to code, keep priority/dedup/cancel and cache. Build on the local-only route established in L1. Preserve unrelated integrations and the existing local HUD speech eligibility rules. Address input/asset failure and cold inference.
- **Tests and acceptance.** Synthesizes intelligibly in six locales with pinned pack, no provider substitution, native and minimized behavior verified, no duplicate/silent fallback, retained setup and output preferences, visual and protocol regressions isolated.
- **Rollback and deliverable.** Keep an approved local-only English path available while rolling back multilingual rendering, preserving locale preference and pack. Disable speech with status if necessary. Deliver worker/template/settings integration and six-language evidence.

## L7 · Cross-platform validation

- **Objective and scope.** Validate all runtime, migration, packaging, resource, CPU and memory expectations in supported Windows and Linux environments.
- **Dependencies and modules.** L1–L6 builds and approved platform matrix/licenses. Packaging, app resources, installer strings, HUD, runtime, audio, settings, native receipts.
- **Tasks and risks.** Test NSIS and Linux target packages, WebView prerequisites, offline voice import, unicode file paths, locale and fallback, mixed DPI, output device loss and degraded renderer. Profile contention and document release limits.
- **Tests and acceptance.** Reproducible packaged tests for six locales and explicit supported distro/session combinations, validated migration and clean offline application operation. Voice/overlay performance and reviewer acceptance recorded with hardware and fixture evidence.
- **Rollback and deliverable.** Roll back package or localized features using stable identity and preserved prefs. Avoid replacing a user DB with Preview data. Deliver verification receipts and accepted platform matrix.

## L8 · Translation tooling and maintenance

- **Objective and scope.** Maintain translation quality, intake, progress, reports and release gates with versioned resources.
- **Dependencies and modules.** Stabilized schema and governance, private/public contribution boundaries approved. Validation scripts/CI, contributor docs, localization/terminology data.
- **Tasks and risks.** Automate missing, duplicate, untranslated and placeholder checks. Add pseudo locales, review metadata and sanitized packet export. Prevent noisy false positives and protect private source and game references.
- **Tests and acceptance.** Validators fail deliberate bad fixtures, detect schema drift, pass legit technical data, give actionable reviewer output and support patch contribution without coding. Previous stable pack builds reproducibly.
- **Rollback and deliverable.** Keep manual release gates and disable a faulty lint check with an audited expiry. Deliver maintained validation, docs and approved contributor workflow.

## L7 evidence

The [L7 report](LOCALIZATION_PHASE_L7_REPORT.md) records the platform evidence at handoff. The [L8 report](LOCALIZATION_PHASE_L8_REPORT.md) records maintenance delivery and current checks. The [documentation index](LOCALIZATION_DOCUMENTATION_INDEX.md) links to the ongoing review and release material.
