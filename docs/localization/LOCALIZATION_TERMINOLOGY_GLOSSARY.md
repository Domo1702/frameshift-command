# Translator glossary for game entities

L4 uses these terms when authoring surrounding dialogue, tables and alerts.
General UI translation resources preserve the resolver as the authority for
game entity labels. Record unresolved casing, context, substitutions or
pronunciation for review. [Language packs](LOCALIZATION_LANGUAGE_PACKS.md)

This glossary uses nominative or standalone labels as displayed in tables, choices and cards. Keep canonical identifiers in translator metadata. Preserve the grammatical role and add independent sentence variants where a language requires inflection, agreement or gender.

| Category | Canonical example | English | Locale examples | Context |
| --- | --- | --- | --- | --- |
| Ship class | 128049249 | Sidewinder | English reference fallback | Hull type. Custom ship names remain exactly as recorded. |
| Commodity | 128049152 | Platinum | Platin (de-DE), Platine (fr-FR), Platino (es-ES), Платина (ru-RU), Platina (pt-BR) | Commodity, price, cargo and mining. |
| Material | 128672318 | Iron | Eisen (de-DE), Fer (fr-FR), Hierro (es-ES), Железо (ru-RU), Ferro (pt-BR) | Raw engineering material. Quantities and grades remain structured. |
| Combat rank | Master | Master | Maître (fr-FR) | Pilot rank in a scan or commander summary. |
| Species | bacterial_01 | Bacterium Aurasus | Preserve reference name or use a locale-matched game observation | Scientific label. Preserve the species/variant distinction. |
| Terraforming | Terraformed | Terraformed | See the resource export | Existing state of a planet. Keep eligibility and progress distinct. |
| Station type | Ocellus | Ocellus Starport | See the resource export | Station model. A station's proper name remains a separate value. |
| Coordinate and route values | SystemAddress, BodyID, LY | Preserve identity or unit | Preserve identity or unit | Route and system values retain their original data and unit. |

Generate the full English and localized glossary with npm run terminology:coverage -- --glossary. The export includes category, ID, English source, each resource label and its status. A dash means no resource label for that locale. Source cells marked unverified use English at runtime unless matching journal evidence exists.

Journal variants, mission title wording and permits remain review items. Provide the exact game version, locale, entity ID, context and corroborating evidence when reviewing a label. Tag examples involving gender, plural forms or case in the Phase L4 translator materials.
