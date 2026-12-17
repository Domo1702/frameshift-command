# FrameShift 2.0.0 Phase L2 report

## 1. Executive summary

Phase L2 moved the majority of detected webview copy across the existing FrameShift modules into the shared English catalogue. The change also extracted and connected the active English Supertonic scripts, added presentation-only hull and command-error descriptors, and expanded the validation and inventory tooling. The remaining frontend candidates and deferred native integrations are recorded below. Full extraction acceptance depends on resolving the remaining applicable cases.

## 2. Repository and branch status

The work is in the `2.0.0` working tree based on `35d0a49`. At review, HEAD and its upstream tracking ref had zero commits of divergence. The uncommitted L0 and L1 changes were preserved. No commit, push, release, or deployment was performed.

## 3. Phase L1 findings incorporated

The L1 offline i18next engine, SQLite locale authority, Preview isolation, English fallback, Supertonic gate and typed bridge remain the active architecture. Preview bundles now allow entire missing namespaces as well as missing keys. Existing languages retain their starter keys.

## 4. Architectural decisions

React looks up scoped English keys during render. Navigation, persisted settings, selects and external tools keep their internal values independent of display text. Rust embeds the authoritative English speech and friendly-error resources. Old notice and error fields continue to accompany optional typed presentation data.

## 5. Files created

New English JSON namespaces cover combat, commander, dashboard, engineering, exobiology, exploration, mining, Powerplay and trade. `scripts/localization-audit.mjs` scans source and measures the language packs. Four new L2 documents cover the English master, coverage, hardcoded candidates and this report.

## 6. Files modified

Most product React views changed across `src/App.tsx` and `src/components/`, including dashboard, settings, combat, mining, engineering, trade, Powerplay, route planning, system searches, fleet, Exploration, Exobiology and HUD. The localisation loader, tests, message boundary, bridge errors, notification presentation path and generated Rust types changed. Rust edits are in `localization.rs`, `localization_desktop.rs`, `error.rs`, `alert_rules.rs`, `voice_core.rs` and `voice.rs`. `package.json` adds an audit command. No L2 dependency version changed.

## 7. Initial hardcoded string count

The repeatable frontend baseline found **4,033 candidates** in the L1 working tree. This includes visible JSX, accessibility text and probable indirect display configuration, feedback and error copy. The L0 historic count used a broader method that also counted reference datasets and help. The final lexical native scan identified 471 review candidates in addition to the frontend scan.

## 8. English master translation-key count

The expanded master contains **3,661 logical message families** and **3,669 JSON leaves**. The baseline resources contained 33 families and 34 leaves. A plural family counts once even when it contains several forms.

## 9. Counts by namespace

The [coverage report](LOCALIZATION_TRANSLATION_COVERAGE.md#english-catalogue) gives measured counts for all 16 existing namespaces and the distribution of remaining frontend candidates.

## 10. Number of strings migrated

The two direct extraction passes recorded **3,670 sites across 91 React files**. A follow-up pass grouped 158 adjacent render runs into interpolation templates. Comparing the complete residual scan with the baseline shows that **3,717 baseline frontend occurrences** disappeared from the hardcoded-candidate inventory. This method counts occurrences, including repeated uses, and is separate from the resource count.

## 11. Duplicate strings consolidated

Across retained keys in the extraction records, **177 additional sites** reuse a matching key. This includes shared actions and labels repeated in the same context. Context and capitalization variants retain separate keys when needed for correct presentation.

## 12. Remaining hardcoded strings

The final scan found **317 frontend candidates**. Of these, 45 are classified exclusions, 25 are deferred runtime or native-linked frontends, and 247 remain open review candidates. The open count contains both visible strings and cases requiring confirmation of their display path. The [hardcoded string report](LOCALIZATION_HARDCODED_STRING_REPORT.md) lists them individually.

## 13. Untranslated exclusions

The exclusions cover IDs, IPC, external protocol literals, proper names, canonical Frontier terminology, authoritative game units and operating-system text. The inventory preserves the category and reason for each classified occurrence.

## 14. Deferred runtime integration

Native window captions, startup or renderer recovery strings, and selected visual alert wording are in the master pack with runtime binding pending. The report lists them by resource key and source. Native HUD text and web display backed by raw native scene strings need the L5 renderer migration. Official game terms belong to L3. Multilingual speech normalization and inference belong to L6.

## 15. Application modules migrated

The rendering pass spans the shell, dashboard, commander, fleet, ship building, mining, exploration, exobiology, combat, engineering, markets, carriers, Powerplay, navigation, settings, accessibility, and existing companion and notification webviews. Configuration supplied indirectly and runtime-generated content have separate coverage and remain visible in the hardcoded report.

## 16. Backend messages

`AppError` retains its existing `code` and English `message`. Three localization command errors optionally include typed presentation metadata. Hull notifications can provide an optional structured percentage alongside the existing English detail, and legacy notices can still render the original field. The operation kind, cooldown, alert classification and stable ID are preserved.

## 17. Interpolation

The migration includes extracted dynamic templates and combined adjacent React text with typed primitive values when conversion preserved current React rendering. A number of complex composed, rich or data-backed messages remain. User and game names stay values.

## 18. Pluralization

Live plural families now cover journal event counts, grouped discovery resources, Powerplay records and commodity result counts. The existing overlay sample family still covers Russian CLDR forms. Tests exercise zero, one, several counts, large values and fractions.

## 19. Formatting

The app shell uses the existing locale-aware number formatter for event counts and a cached timestamp helper for non-English presentation. Existing English sync formatting and HUD gameplay units were preserved. Hull details use percentage formatting with the existing numeric reading. A wider formatting sweep remains pending for specialized views.

## 20. Accessibility

Label, alt, description, title and placeholder copy were migrated alongside visible JSX. ARIA relationships, focus handling and tab selectors use the existing IDs. Browser tests exercise localized accessible labels and option values in the settings flow.

## 21. Overlays

React companion and Tactical HUD surfaces use feature keys. Five native captions were extracted as L5 work. C++ drawing, layout, transport and update frequency remain outside this migration.

## 22. Notifications

Common popup actions, accessible labels, history rendering, stable-kind operation titles and the typed hull detail were migrated. The pack includes English templates for other Rust operations. Some alerts still carry presentation copy from producers or native renderers and use their compatible English fields.

## 23. Supertonic speech

`speech.json` contains the existing navigation, carrier, combat, mining, Exobiology, HGE, Powerplay and preview wording. The Rust worker reads the embedded master. Queue, line normalization, output routing, deadlines and deduplication are unchanged. Non-English script availability and third-party routing remain governed by L1.

## 24. English speech regression

The existing Rust voice tests passed against the migrated templates. These cover decisions and generated text, including exact critical alerts and queue behaviour. A new localization assertion verifies that inserted argument text is not parsed as template syntax. Actual model inference and listening remain unverified.

## 25. Additional language coverage

Each of the five Preview packs retains **33** logical message families and lacks **3,628** of the current English master families. All five packs remain incomplete Preview. See the [coverage report](LOCALIZATION_TRANSLATION_COVERAGE.md#language-packs) for exact readiness and obsolete-key counts.

## 26. Hardcoded string detection

Run `npm run localization:audit -- --details` for current source paths, line numbers and candidate classification. The script uses TypeScript syntax and a comment-aware native lexical scan. Its component-key reference pass found zero unreferenced candidates within its static and interpolated-prefix rules. This check is scoped to component keys and cannot attest to every dynamic or native lookup.

## 27. Translation validation

Resource tests verify valid JSON, registered locale/namespace paths, duplicate keys, placeholder parity, Unicode, plural structure, and fallback for missing Preview namespaces. TypeScript validates scoped calls against the English pack.

## 28. Pseudo-localization

The development mode exercises expanded accented labels in the shell, settings and Surface Tracker. Settings use stable option IDs. Browser fixtures also cover existing German and Russian text with English fallback. Full native scale and text expansion acceptance remain separate.

## 29. Frontend tests

Vitest passed **4,512 tests across 122 files** on the final working tree. TypeScript and ESLint passed. The installed dependency tree confirmed the pinned L1 i18next packages.

## 30. Rust tests

The all-feature Windows Rust desktop harness passed **431 active tests**, with 13 intentionally ignored. The harness used the Tauri Common Controls manifest with the available Windows GNU linker. Rust formatting and `cargo check --all-targets --all-features` passed. Strict all-feature Clippy reported the same 15 existing warnings as Phase L1.

## 31. Integration and regression tests

All 273 Playwright cases completed on the final working tree. The runner reports **266 passed on the first attempt and seven passed on retry**, with zero final failures. The retries were in Elite Intel, Exobiology intelligence, combat operations and planning. The run covered the expanded browser localization tests and existing feature, popup video, gameplay and accessibility-label scenarios. A previous run under concurrent builds reached its overall time limit. The final run used an independently managed local Vite server and completed normally.

## 32. Windows validation

The final packaged Preview executable passed Windows native locale and desktop integration smoke tests. WebDriver verified OS-mode startup in English, German switching across the main window and Surface Tracker, reopening the tracker, rejecting overlay preference writes, following French and Russian synthetic headers, preserving independent English speech, reporting French speech unavailable, and restoring preferences after restart. The 11 existing Elite Intel checks also passed. Synthetic journals were unchanged. The installer itself was not executed.

## 33. Linux validation

Linux desktop packaging, native rendering and audio were not tested from this Windows checkout. Existing browser Linux settings scenarios and Linux locale precedence fixture tests cover their simulated boundaries.

## 34. Build and packaging

Production Vite and Preview Vite builds succeeded. The Windows MSVC Tauri CLI completed the existing combined Preview build and created an NSIS x64 installer. The final installer contains 69,109,969 bytes and has SHA-256 `1f8178063ce5f105e5f1ae39e0f7b28cc0eef5910f5764107b4b21949f62c29b`. Native pages used `tauri.localhost` and the compiled browser preview switched languages offline without a translation request. No package was published.

## 35. Performance

Seven interleaved fresh browser contexts per build were tested on the same Windows x64 Ryzen 7 7700X host, Node 24.19.0 and headless Edge 158. The saved Phase L1 Preview was compared to the compiled L2 Preview using local static hosting. Startup ends at the navigation landmark and overlay opening ends at the Surface Tracker heading. Renderer heap is the browser's JavaScript estimate.

| Measurement | L1 Preview | L2 Preview |
| --- | ---: | ---: |
| Main window ready, median | 253.1 ms | 237.2 ms |
| Surface Tracker ready, median | 208.6 ms | 182.0 ms |
| Renderer JavaScript heap, median | 15,144,673 B | 15,796,316 B |
| Main JavaScript chunk | 2,572,666 B | 2,734,151 B |
| Main JavaScript chunk, default Node gzip | 587,863 B | 623,683 B |

The English-to-German switch took a median of 10.6 ms to the main heading and 12.1 ms to the tracker heading. Seven offline switches generated zero network requests. L2 added 161,485 raw bundle bytes and 35,820 gzip bytes. Timing differences from this small harness are not a claim of improvement. Native memory, dashboard/table frame time, journal throughput and audible inference were not benchmarked.

## 36. Known limitations

Indirect configuration, composed scopes and the remaining user-facing error paths require review. L3 terminology and L5/L6 integrations remain separate. The five Preview languages are drafts. No full coverage claim is based on the number of keys.

## 37. Manual acceptance still open

Review remaining indirect strings and confirm every legitimate exclusion. Exercise the game with native overlays at supported scales on Windows and Linux. Verify playback and cancellation through a provisioned Supertonic model. Use native-speaker review for production language packs.

## 38. Documentation

The localization directory contains the English master guide, coverage report, hardcoded report and L2 summary, plus updated architecture, inventory, developer guide, translator guidelines, test plan and roadmap.

## 39. Phase L3 readiness

L2 is not ready for a complete handoff to L3. The canonical identity boundary is established and the English master already supports the migrated surfaces. Resolve the 247 open frontend candidates and reconcile the native review queue before closing extraction acceptance. Keep the 25 deferred frontend integrations and the explicitly extracted native templates linked to L5. No Phase L3 changes were made.
