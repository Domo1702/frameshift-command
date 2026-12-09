# FrameShift localization developer guide

Run `npm run i18n:check` before proposing localization changes. Use `npm run i18n:changes -- --base <commit>` when English wording or translator context changes. For review of localized catalogues, export a single namespace and use the dry-run import and patch flow. [Commands](LOCALIZATION_TRANSLATION_TOOLING.md) · [Contributions](LOCALIZATION_CONTRIBUTION_WORKFLOW.md)

Game entity labels belong to the canonical terminology registry. Resolve by
category, ID and current application locale at a presentation boundary. Keep
the original values in selection state, provider arguments and saved records.
For journal fields, use the existing observation evidence through the
terminology bridge. [Terminology architecture](LOCALIZATION_TERMINOLOGY_ARCHITECTURE.md)
· [Maintenance](LOCALIZATION_TERMINOLOGY_MAINTENANCE.md)

Use the [English master guide](LOCALIZATION_ENGLISH_MASTER_PACK.md) to choose a feature namespace. Validate the resource contract with `npm test -- src/localization` and inspect coverage or remaining source literals with `npm run localization:audit -- --details`. Keep placeholder names descriptive and write one template for a complete sentence wherever the rendering boundary allows.

## Start with the English catalogue

In `src/localization/locales/en-GB/`, add a stable semantic key to the JSON namespace for its feature. The initial namespaces are `common`, `navigation`, `settings`, `errors`, `overlay`, `notifications` and `speech`. To add a namespace, add its English resource and import it into `english` in `src/localization/catalogues.ts`. That object drives namespace initialization and the i18next TypeScript key type. The bundled resource glob finds the corresponding locale resources automatically. Put translator context in the accompanying glossary or review packet.

Use one phrase for the whole idea. Add `{{name}}` or another named placeholder if a value can be reordered. In JSON, the localized template owns the surrounding spaces and punctuation. Pass the value as an interpolation argument. `LocalizedMessage` variants enforce argument types for structured notices. Keep system names, canonical game tokens, IDs, event names, stored preference keys, technical diagnostics and unit values outside catalogues.

```tsx
const { t } = useTranslation('settings');
<p>{t('language.display', { language: 'Deutsch' })}</p>
```

Use `_one`, `_other` and any other required locale suffixes for an i18next plural family. Call the stem and pass a numeric `count`. Russian includes `few` and `many` for several integer counts and `other` for fractional counts. Keep a single logical key per message across locales.

```tsx
const { t } = useTranslation('overlay');
<span>{t('samples.remaining', { count: 2 })}</span>
```

## Locale state, formatting and messages

`useLocalization()` subscribes to `LocalizationSnapshot` without restarting the screen. `applicationLocale` is the currently displayed language, `preferredLocale` is the supported language chosen by the resolver before readiness gates, and `speechLocale` is the independently resolved speech preference. The `speechImplemented` flag describes script support in this version. Device, pack and asset readiness come from the existing voice library status. Rust persists settings with `set_localization` and publishes `localization-changed`; a newly opened window reads `get_localization` after registering its listener. Use `localization.save({ ...patch })` for a controlled user edit; it serializes writes against the latest received preferences.

`formatters(locale)` handles display units and caches the Intl objects. Components format through `useDisplayFormat()` (`src/localization/use-display-format.ts`), which is `formatters` for the display language and re-renders on a language change; English always uses `en-IE` formats (`englishFormats`), never the operating system's. Code outside React uses `displayFormat(language)`. Pass the original typed values to `percentage(25)` for a 0–100 percent, or `ratio(0.25)` for a fraction; both take an optional count of fixed decimals. `date` and `time` can accept an explicit UTC zone; `timestamp`, `numericDate` and `timeOfDay` give figures to the second. Distance, mass, temperature, speed and other display helpers accept units without mutating measurements. Use the existing date, unit or rounding semantics when migrating a specific surface.

A game identifier no catalogue names (`$economy_HighTech;`, `SRV_Scarab`) is shown through `spelledOut` in `src/localization/game-text.ts`, never as the raw symbol. Station services are named through `stationServiceName`/`stationServiceText` in `src/lib/station-services.ts`, and material categories through `materialCategoryText` in `src/lib/materials-inventory.ts`.

A failure the front end raises for the commander throws `LocalizedError` (`src/lib/localized-text.ts`) with a namespace-qualified catalogue key and its values; its `message` is the English master's wording, for logs and tests. A value may itself be catalogue text, or a list of it, which is put in words in the same language; numbers other than `count` are shown in the display language's digits. A backend failure arrives as `CommandError`, whose `message` is the backend's English and whose optional `presentation` is its `LocalizedMessage`. A screen shows any caught error through `localizedErrorText(i18n, e)`, never `String(e)` or `e.message`, so the text is translated when shown rather than when the error was created. A store that keeps a failure's text for a screen to show later words it inside its own sentence with `failureText(engine, key, e)`, which falls back to the English master before the catalogues are loaded.

For Rust-owned message contracts, extend `LocalizedMessage` in `src-tauri/src/localization.rs` with the stable, namespace-qualified key and typed arguments, then regenerate TypeScript through the existing `npm run types`. Add the frontend rendering branch in `src/localization/messages.ts`. A message descriptor is a presentation value. Preserve the event ID, action, original source, severity, thresholds and transport compatibility. The hull title pilot reads the established operation kind and renders the title at the UI boundary. Old journal and notice records retain their original presentation fields.

## Register and validate a locale

Add a locale entry in `src/localization/registry.json` with native and English names, text direction, readiness, OS and verified journal aliases, and the model language mapping. Add one resource per implemented namespace and update the registry and resource tests. A locale marked `readiness: "preview"` shows only in Preview builds; the stable desktop presents the English master for it. The five current translations were marked available on 2026-12-08, before native-speaker review, so ordinary builds show them; the language setting notes that review is pending and asks for reports of wording problems (`settings:language.reviewPending`). Verify model capability separately before changing the speech support flag.

Run `npm test -- src/localization` for JSON, duplicate keys, namespace paths, key/argument/plural parity, fallback, formatting and synchronization checks. Run `npm run test:ui -- localization.spec.ts` for browser preview behavior, and the repository's Rust and TypeScript checks for changes across the bridge. Use `?pseudoLocale=1` in development, or `?view=surface-tracker&pseudoLocale=1` for the overlay pilot. Pseudo-localization accents and expands text while preserving named placeholders and formatting tokens. It applies for the life of that development webview.

## Adding or changing a spoken line

Keep the original event, eligibility and priority. Add the semantic key to the English speech master and all supplementary speech packs, preserving the named argument contract. Use typed values in Rust and exercise non-ASCII text through real inference. Use [the speech pipeline](LOCALIZATION_SPEECH_PIPELINE.md), [pronunciation policy](LOCALIZATION_SPEECH_PRONUNCIATION.md) and [acceptance tests](LOCALIZATION_SPEECH_ACCEPTANCE_TESTS.md).
