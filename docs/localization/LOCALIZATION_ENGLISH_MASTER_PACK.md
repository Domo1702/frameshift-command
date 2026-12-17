# FrameShift English master pack

`src/localization/locales/en-GB/` is the authoritative catalogue for English and the per-key fallback for every other language. The registry's `readiness` controls availability: the five translations are `available` and cover every namespace.

## Ownership

| Resource | Owns |
| --- | --- |
| `common` | Shared actions and status, generic UI primitives and small workspaces |
| `navigation` | Application shell, route planning and mission-route UI |
| `dashboard` | Commander dashboard, current ship and current system summaries |
| `settings` | Settings, updates, local voice controls and Elite Intel integration UI |
| `commander` | Fleet, ship fittings, stored modules and build planning |
| `mining`, `exploration`, `exobiology`, `combat` | Respective intelligence modes and presentation panels |
| `engineering`, `trade`, `powerplay` | Materials and engineering, market and carrier workspaces, and Powerplay |
| `overlay` | Companion rendering, Tactical HUD controls and reserved native captions |
| `notifications` | Visual alerts, evidence, current and archived messages |
| `errors` | Friendly bridge errors and reserved native recovery messages |
| `speech` | Current English Supertonic utterances and sample text |

The runtime uses typed lookup keys inferred from the English resources. Use a component or domain group followed by a semantic role or key. Keep the key stable when the wording changes. `navigation:pages.systemSearch` describes visible copy while `Live Galaxy` remains the internal route. `navigation:aria.liveGalaxy` preserves its established accessible label. Keep distinct labels when context affects the translation. A common action such as `common:actions.close` can serve multiple close buttons.

## Values and runtime boundaries

- Use `{{name}}` placeholders with lower-camel-case argument names. Pass source values as data and an existing formatter's display result where required. Complete sentences let translators reorder placeholders. Some rich and composed views still have fragments; see the remaining-string report.
- Use numeric `count` with `_one` and `_other` in English. Other locales add their CLDR forms when they translate that family. A `displayCount` placeholder can preserve established precision while `count` selects the family.
- Read controlled view keys during render. Keep React keys, option values, routes, preferences, IPC tokens, incoming provider fields and journal identifiers independent. Name and label maps can share a stable identifier and have different display copy.
- Use the Rust `LocalizedMessage` contract for typed publisher data. Older notice records retain their original title/detail and Rust errors retain existing code/message. The webview validates optional descriptors before displaying them. Runtime delivery, cooldown and address fields do not read translated text.
- The Rust scheduler resolves English speech strings from the same `speech.json` file. Keep voice material, credit, place and optional species arguments separate, and preserve the existing eligibility, cancellation and dispatch rules. The speech namespace belongs to the audio path. L6 handles multilingual synthesis and speech normalization.
- Keep Frontier and journal entity IDs, material and ship identities, species names and user-entered names in their own fields. L3 owns official terminology mappings and matching. Platform and external-provider diagnostics retain their provenance.

## Editing the master

Start with English and choose a shared key only if the task and grammar match. Register a new feature namespace in `catalogues.ts` before using it. Update the pack and its callers together if the placeholder contract changes. When deleting a key, check TS/TSX/Rust references, the five translations and the extracted-but-deferred list. Run `npm run check`, `npm test -- src/localization` and `npm run localization:audit`. A locale whose readiness is `preview` displays only in Preview builds; elsewhere it uses English.

The [string inventory](LOCALIZATION_STRING_INVENTORY.md) identifies source groups. The [hardcoded string report](LOCALIZATION_HARDCODED_STRING_REPORT.md) lists the remaining candidates and open runtime integrations.
