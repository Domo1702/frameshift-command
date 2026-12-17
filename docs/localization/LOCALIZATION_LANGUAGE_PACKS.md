# FrameShift language packs

Phase L4 added translations for Deutsch (de-DE), Français (fr-FR),
Español de España (es-ES), Русский (ru-RU) and Português (Brasil) (pt-BR).
All five are available in every build and ship without native-speaker review
(user decision, 2026-12-09); wording problems are fixed as commanders report
them.
English (en-GB) is the authoritative master and visual fallback. All six
languages use the same application bundle and settings storage.

## Resource structure

Each locale contains the same 16 feature namespaces in
src/localization/locales. The English namespace imports define the TypeScript
key contract. Preserve semantic message IDs, named arguments and case-sensitive
operational identifiers. Keep fictional names, ship names, station names,
ship configurations, author names and proper nouns in their source fields.

The Phase L3 terminology registry handles known game entities. Its verified
names and same-session journal evidence take precedence for eligible
observations. Its missing names use the documented English reference and
identifier fallbacks. Catalogue translations provide surrounding sentences
and labels. [Terminology glossary](LOCALIZATION_TERMINOLOGY_GLOSSARY.md)

## Plurals and formatting

English and German use one and other. French, European Spanish and Brazilian
Portuguese ship one, many and other forms using the current Intl rules. The
Brazilian Portuguese pack also covers zero explicitly for count messages.
Russian uses one, few, many and other, with fractional cases in other.
Semantic coverage counts each family once, and validation checks every
required suffix. Use a numeric count to choose the form and the shared Intl
formatters for formatted display values. Canonical IDs, units, thresholds and
precision belong to the relevant feature. [Developer guide](LOCALIZATION_DEVELOPER_GUIDE.md)

## Switching and status

Settings → Language & Voice keeps the current OS, Elite Dangerous and manual
choices. The application session publishes committed locale revisions. Loaded
webviews apply the locale in place, maintaining their own view state. The
stable availability gate keeps the non-English packs at Preview until their
review and release requirements are met. The voice selector reports the
independently resolved speech preference and current synthesis readiness.

Translated overlay, notification and speech resources cover their English
masters. L5 owns the remaining native notification and overlay rendering.
L6 owns multilingual Supertonic inference, pronunciation and playback.

## Maintaining an entry

Update the English semantic key and every affected translation alongside its
real rendering context. Preserve existing translations where the English
meaning and arguments are unchanged. Review accessible names together with
visible labels. Use an entire template when grammar varies with the action,
quantity, number or entity. Run the existing resource and browser checks and
regenerate the coverage report before changing readiness.

    npm run localization:audit -- --packs-only --details --check-packs
    npm run terminology:coverage
    npm test -- src/localization
    npm run test:ui -- localization.spec.ts
