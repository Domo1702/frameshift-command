# Central localization architecture

Phase L8 uses the same canonical locale and message paths. Maintenance operates on repository catalogues, an optional translation context and review register, and an export/patch boundary outside the runtime. [Tooling](LOCALIZATION_TRANSLATION_TOOLING.md) · [Documentation index](LOCALIZATION_DOCUMENTATION_INDEX.md)

## L5 overlay and notification presentation

Rust reads native captions from the shared overlay JSON. The existing Tactical
HUD scene bridge repaints artwork after an application-locale revision. New
notification descriptors extend the existing archive and overlay payload
alongside original text. Preferences, rules and event IDs stay with their
existing owners.
[Overlay architecture](LOCALIZATION_OVERLAY_ARCHITECTURE.md) · [Notification architecture](LOCALIZATION_NOTIFICATION_ARCHITECTURE.md)

## L4 language packs

The five additional locales cover the 16 English namespaces in the shared
offline bundle. Resource validation counts logical messages and the plural
forms needed in each locale. All five are available (`readiness: "available"`,
2026-12-08) and ship without native-speaker review (user decision, 2026-12-09), and
speech execution has its independent capability gate. Frontend and native
runtime coverage remain tracked separately. [Language packs](LOCALIZATION_LANGUAGE_PACKS.md)

## L3 game terminology

The offline game terminology registry resolves presentation labels by category,
canonical ID and requested locale. The desktop can supply evidence from the
original accepted journal row and its preceding same-file header. Existing
locale preferences, i18next app copy and typed speech templates keep their own
roles. [Game terminology architecture](LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md)

## L2 extraction

Feature catalogues now cover the WebView presentation slices documented in the [English master guide](LOCALIZATION_ENGLISH_MASTER_PACK.md). `catalogues.ts` loads English and overlays available Preview resources locally. Preview can omit a namespace while its authors work on it. Static route and settings identifiers remain unchanged. The typed bridge can attach optional localized descriptors to existing English error and notification payloads. Rust embeds the English speech namespace and keeps presentation separate from speech eligibility and queue ownership.

## L1 implementation

L1 uses i18next for webview translation and react-i18next for React subscriptions. Offline Vite JSON imports fit the React 19, TypeScript 5.9, Vite 8 entry in `package.json` and `src/main.tsx`. The application pins `i18next@27.2.4` and `react-i18next@18.0.3`. The tagged core manifest requires Node ≥22 and accepts TypeScript 5–7. The React binding accepts React ≥18, i18next ≥27.0.1 and TypeScript 5–7. Both projects publish under MIT. L1 uses typed string keys inferred from the English resources. The [L1 report](LOCALIZATION_PHASE_L1_REPORT.md) records dependency validation, bundle measurements and packaging limits. [i18next manifest](https://raw.githubusercontent.com/i18next/i18next/v27.2.4/package.json) · [react-i18next manifest](https://raw.githubusercontent.com/i18next/react-i18next/v18.0.3/package.json) · [i18next types](https://www.i18next.com/overview/typescript)

Use the existing Tauri bridge and SQLite preference storage. Use i18next binding and standard `Intl` together. A local hand-rolled React string table would require maintaining React subscriptions, fallbacks and plural behavior already covered by these packages. Browser language detection plugins or HTTP catalogue loaders would add competing locale state or network I/O. Pass an explicitly selected locale and bundled resources instead. [i18next plurals](https://www.i18next.com/translation-function/plurals)

## Authoritative resources

```text
src/localization/
  catalogues.ts
  contract.ts
  formatters.ts
  i18n.ts
  locale-registry.ts
  messages.ts
  preview.ts
  registry.json
  session.ts
  locales/
    en-GB/{common,navigation,settings,errors,overlay,notifications,speech}.json
    de-DE/  fr-FR/  es-ES/  ru-RU/  pt-BR/
src-tauri/src/
  localization.rs
  localization_desktop.rs
```

Name modules by responsibility and import them explicitly, consistent with the repository's guidance on barrels. Desktop locale resolution lives in `localization.rs` and `localization_desktop.rs`. The browser preview uses `preview.ts` through `preview-backend.ts` and persists to its existing mock preference storage. Both read `registry.json`. Rust IPC contracts export through ts-rs. The registered packs bundle offline, and only Preview can display the five unreviewed translation sets. Keep the six packs in one application distribution. Add locale packs through catalogues, review metadata and mapping data.

English `en-GB` owns the logical key schema and fallback value. Use nested JSON, namespace files and semantic keys such as `notifications.combat.hullDamage.title`, `speech.combat.hullDamage`, `mining.resources.limpets.remaining` and `settings.language.application`. In i18next, the namespace-qualified form is `notifications:combat.hullDamage.title`. Keep keys stable when copy changes. Domain owners own IDs, meaning and typed arguments. Localization maintainers own English templates, validation and shared copy. Target-language reviewers own wording and terminology sign-off. In L1, `catalogues.ts` registers types directly from the English JSON imports and Vitest checks matching placeholder names. Rust-defined `LocalizedMessage` supplies typed dynamic arguments for the notification proof of concept.

Use i18next JSON plural forms for React. Validate each logical plural family against the locale and number domain. Russian integer cardinal forms include one, few, many, and fractional input requires other. French, Spanish and Portuguese can require additional CLDR categories for certain magnitudes. Use versioned CLDR tests and `Intl.PluralRules`; do not assume English suffixes define the target schema. Localize full sentences and optional variants. Keep placeholders named and reorderable. Format dates, times, decimals and ratios with cached `Intl.DateTimeFormat` and `Intl.NumberFormat` instances at presentation. Type ratio and 0–100 inputs separately and keep the original timestamps, UTC deadlines, game units, precision and domain values. [CLDR plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html)

## Rust-owned rendering and event contracts

Rust owns the authoritative resolved locale and revision. A Rust test reads the same bundled English `speech.json`, proving the resource boundary. L1 does not migrate native HUD strings or introduce a Rust locale formatter. A generated native catalogue and shared number/plural rendering fixtures remain planned for later phases. Reuse `serde_json` for catalogue parsing and validate a constrained subset of named substitutions and plural families. Use shared conformance fixtures. Confirm parity with a CLDR-backed Rust formatter and plural evaluator in L1 before broad native migration. Consider ICU4X locale, decimal and plural crates only if that spike confirms need, compatibility and packaged data footprint. A second editable dictionary, a general expression language, or an active webview would add avoidable dependencies. Convert legacy strings at presentation edges and preserve technical diagnostics in English. C++ helpers should draw already-rendered UTF-8 rather than carry a third catalogue.

Future event shape example, illustrative of an existing hull alert:

```json
{
  "eventType": "hull",
  "presentation": {
    "messageId": "combat.hullDamage",
    "args": { "percent": 25 }
  },
  "severity": "critical"
}
```

The concrete contract adds stable event identity or existing dedup key, timestamp, priority, optional typed canonical entity IDs and a discriminated argument type. Model the rendering context separately from event identity, and scope locale invalidation to the renderer or worker. Keep dates and durations numeric until presentation. Reuse the authoritative `kind` and identity fields where contracts already have them. Keep legacy `title` and `detail` / `description` while migrating consumers, and validate additive IPC through Rust-derived ts-rs types and the bridge. Localize once per surface or revision. Preserve command IDs, event names, payload meaning, domain facts, filters, dedup and thresholds. Existing `AppError` code/message remains readable while typed, localized error IDs replace display uses one by one. High-risk paths include `voice_core.rs` English title checks, native HUD preformatted text, `notification-core.ts` history and legacy producers.

## Lifecycle and lookup

Read persisted locale state before first render, subscribe to revisioned Tauri updates and reconcile the initial response with any newer event. Apply the newest revision only, including after reload or a newly opened window. Load the active resources and the bundled English fallback before swapping and set document `lang`. Fall back by key and record a bounded diagnostic for each missing locale/key pair in development, excluding interpolation values. Missing baseline keys fail validation. Keep locale subscriptions independent of snapshot diffs, ongoing queries and gameplay watchers. Language changes affect presentation immediately and never invoke alert eligibility, play speech or redo a query simply to retranslate labels. `session.ts` ignores older revisions, serializes local writes and releases listeners when a webview closes. Resources are eager local Vite imports in L1. `journal.rs` signals potential new headers from the existing accepted-event scan, so ordinary journal and telemetry updates bypass the locale query.

[Language and voice settings](LOCALIZATION_LANGUAGE_SETTINGS.md) · [Overlay and notification ownership](LOCALIZATION_OVERLAY_NOTIFICATIONS.md) · [Contributor validation](LOCALIZATION_TRANSLATION_GUIDELINES.md)

## L6 speech rendering

The native worker embeds all six speech catalogues. Gameplay and visual descriptors continue to carry their original event identity. Pending jobs render at dispatch after a locale switch. See the [speech pipeline](LOCALIZATION_SPEECH_PIPELINE.md) and [queue contract](LOCALIZATION_SPEECH_QUEUE.md).
