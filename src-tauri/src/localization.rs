//! Locale data shared with Vite. Gameplay and journal reduction never depend on presentation locale.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::LazyLock;
use ts_rs::TS;

pub const ENGLISH: &str = "en-GB";
pub const PREF: &str = "localization_v1";

#[cfg(any(feature = "desktop", test))]
pub(crate) fn overlay_caption(locale: &str, window: &str) -> Option<&'static str> {
    static OVERLAYS: LazyLock<BTreeMap<&str, Value>> = LazyLock::new(|| {
        macro_rules! catalogue {
            ($locale:literal) => {
                (
                    $locale,
                    serde_json::from_str(include_str!(concat!(
                        "../../src/localization/locales/",
                        $locale,
                        "/overlay.json"
                    )))
                    .expect("validated overlay catalogue"),
                )
            };
        }
        BTreeMap::from([
            catalogue!("en-GB"),
            catalogue!("de-DE"),
            catalogue!("fr-FR"),
            catalogue!("es-ES"),
            catalogue!("ru-RU"),
            catalogue!("pt-BR"),
        ])
    });
    let caption = |locale| {
        OVERLAYS
            .get(locale)?
            .get("nativeWindows")?
            .get(window)?
            .as_str()
    };
    caption(locale).or_else(|| caption(ENGLISH))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Locale {
    os_aliases: Vec<String>,
    game_aliases: Vec<String>,
    readiness: String,
    supertonic_code: String,
    speech_implemented: bool,
}
pub(crate) fn speech_locale(id: &str) -> Option<(&'static str, &'static str)> {
    let (id, info) = REGISTRY.get_key_value(id)?;
    info.speech_implemented
        .then_some((id.as_str(), info.supertonic_code.as_str()))
}

static REGISTRY: LazyLock<BTreeMap<String, Locale>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/localization/registry.json"))
        .expect("the bundled locale registry is validated by localization tests")
});

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum ApplicationLanguageMode {
    Game,
    System,
    #[default]
    Manual,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum SpeechLanguageMode {
    #[default]
    Application,
    Manual,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LanguagePreferences {
    pub application_mode: ApplicationLanguageMode,
    pub application_locale: String,
    pub speech_mode: SpeechLanguageMode,
    pub speech_locale: String,
}
impl LanguagePreferences {
    pub fn initial(fresh: bool) -> Self {
        Self {
            application_mode: if fresh {
                ApplicationLanguageMode::System
            } else {
                ApplicationLanguageMode::Manual
            },
            application_locale: ENGLISH.into(),
            speech_mode: SpeechLanguageMode::Application,
            speech_locale: ENGLISH.into(),
        }
    }

    pub fn valid(&self) -> bool {
        REGISTRY.contains_key(&self.application_locale)
            && REGISTRY.contains_key(&self.speech_locale)
    }

    pub fn from_stored(value: Value) -> Option<Self> {
        if value["version"] != 1 {
            return None;
        }
        let preferences: Self = serde_json::from_value(value).ok()?;
        preferences.valid().then_some(preferences)
    }

    pub fn stored(&self) -> Value {
        serde_json::json!({
            "version": 1,
            "applicationMode": self.application_mode,
            "applicationLocale": self.application_locale,
            "speechMode": self.speech_mode,
            "speechLocale": self.speech_locale,
        })
    }
}

/// A localized journal field needs a documented game language or an exact regional tag.
pub fn journal_term_locale(value: &str) -> Option<&'static str> {
    let value = value.trim().replace('_', "-");
    REGISTRY
        .iter()
        .find(|(id, locale)| {
            id.eq_ignore_ascii_case(&value)
                || locale
                    .game_aliases
                    .iter()
                    .any(|alias| alias.eq_ignore_ascii_case(&value))
        })
        .map(|(id, _)| id.as_str())
}

/// Normalize system language tags (including POSIX encoding/modifiers) and documented journal aliases.
pub fn normalize(value: &str, journal: bool) -> Option<&'static str> {
    let value = value.trim();
    if value.is_empty() || value.len() > 80 {
        return None;
    }
    if journal {
        if let Some((id, _)) = REGISTRY.iter().find(|(_, locale)| {
            locale
                .game_aliases
                .iter()
                .any(|alias| alias.eq_ignore_ascii_case(value))
        }) {
            return Some(id);
        }
    }
    let base = value.split(['.', '@']).next()?.replace('_', "-");
    let mut parts = base.split('-');
    let language = parts.next()?;
    if parts.any(|part| {
        !(1..=8).contains(&part.len()) || !part.bytes().all(|b| b.is_ascii_alphanumeric())
    }) {
        return None;
    }
    REGISTRY
        .iter()
        .find(|(id, locale)| {
            id.eq_ignore_ascii_case(&base)
                || locale
                    .os_aliases
                    .iter()
                    .any(|alias| alias.eq_ignore_ascii_case(language))
        })
        .map(|(id, _)| id.as_str())
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LocalizationSnapshot {
    pub revision: u32,
    pub preferences: LanguagePreferences,
    pub preferred_locale: String,
    pub application_locale: String,
    pub speech_locale: String,
    pub supertonic_code: String,
    pub speech_implemented: bool,
    pub preview: bool,
}
pub fn resolve(
    preferences: &LanguagePreferences,
    game: Option<&str>,
    system: Option<&str>,
    preview: bool,
    revision: u32,
) -> LocalizationSnapshot {
    let system = system.filter(|id| REGISTRY.contains_key(*id));
    let game = game.filter(|id| REGISTRY.contains_key(*id));
    let preferred = match preferences.application_mode {
        ApplicationLanguageMode::Manual => Some(preferences.application_locale.as_str()),
        ApplicationLanguageMode::Game => game.or(system),
        ApplicationLanguageMode::System => system,
    };
    let preferred = preferred
        .filter(|id| REGISTRY.contains_key(*id))
        .unwrap_or(ENGLISH);
    let application = if REGISTRY[preferred].readiness == "available" || preview {
        preferred
    } else {
        ENGLISH
    };
    let speech = match preferences.speech_mode {
        SpeechLanguageMode::Application => application,
        SpeechLanguageMode::Manual => &preferences.speech_locale,
    };
    // A validated preference always has a mapping. The optional lookup also makes invalid inputs fail closed.
    let capability = REGISTRY.get(speech);
    LocalizationSnapshot {
        revision,
        preferences: preferences.clone(),
        preferred_locale: preferred.into(),
        application_locale: application.into(),
        speech_locale: speech.into(),
        supertonic_code: capability
            .map(|entry| entry.supertonic_code.clone())
            .unwrap_or_default(),
        speech_implemented: capability.is_some_and(|entry| entry.speech_implemented),
        preview,
    }
}

/// A typed presentation payload. Existing alert/event delivery and thresholds are independent of this descriptor.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(tag = "messageKey", content = "arguments")]
#[ts(export)]
pub enum LocalizedMessage {
    #[serde(rename = "notifications:hull.title")]
    HullTitle,
    #[serde(rename = "notifications:hull.message")]
    HullIntegrity { percent: f64 },
    #[serde(rename = "notifications:operations.hullAt")]
    OperationHullAt { percent: f64 },
    #[serde(rename = "errors:language.unavailable")]
    LanguageUnavailable,
    #[serde(rename = "errors:language.mainWindow")]
    LanguageMainWindow,
    #[serde(rename = "errors:language.unsupported")]
    LanguageUnsupported,
    #[serde(rename = "speech:hull")]
    SpokenHullDamage,
}

impl LocalizedMessage {
    #[cfg(any(feature = "desktop", test))]
    pub(crate) fn english_error(&self) -> Option<&'static str> {
        static ERRORS: LazyLock<Value> = LazyLock::new(|| {
            serde_json::from_str(include_str!(
                "../../src/localization/locales/en-GB/errors.json"
            ))
            .expect("the bundled English errors catalogue must be valid JSON")
        });
        let key = match self {
            Self::LanguageUnavailable => "unavailable",
            Self::LanguageMainWindow => "mainWindow",
            Self::LanguageUnsupported => "unsupported",
            _ => return None,
        };
        ERRORS["language"][key].as_str()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn caption_catalogues_follow_the_application_locale_with_english_fallback() {
        for locale in REGISTRY.keys() {
            for window in [
                "carrier",
                "discovery",
                "exobiology",
                "navigation",
                "surface",
            ] {
                let caption = overlay_caption(locale, window).unwrap();
                assert!(caption.starts_with("FrameShift"));
                if locale != ENGLISH {
                    assert_ne!(Some(caption), overlay_caption(ENGLISH, window));
                }
            }
        }
        assert_eq!(
            overlay_caption("unsupported", "surface"),
            overlay_caption(ENGLISH, "surface")
        );
        assert_eq!(overlay_caption(ENGLISH, "unknown"), None);
    }

    #[test]
    fn resolves_regional_os_and_documented_journal_aliases() {
        for (alias, locale) in [
            ("en_IE", "en-GB"),
            ("de_AT.UTF-8", "de-DE"),
            ("fr-CA", "fr-FR"),
            ("es-MX", "es-ES"),
            ("ru-RU", "ru-RU"),
            ("pt_PT", "pt-BR"),
        ] {
            assert_eq!(normalize(alias, false), Some(locale));
        }
        assert_eq!(normalize("French/FR", true), Some("fr-FR"));
        assert_eq!(normalize("French/FR", false), None);
        for invalid in ["", "C.UTF-8", "POSIX", "zz-ZZ", "de-!!", "de/DE"] {
            assert_eq!(normalize(invalid, false), None);
        }
    }

    #[test]
    fn upgrades_keep_english_and_new_installations_follow_the_os() {
        assert_eq!(
            LanguagePreferences::initial(false).application_mode,
            ApplicationLanguageMode::Manual
        );
        assert_eq!(
            LanguagePreferences::initial(true).application_mode,
            ApplicationLanguageMode::System
        );
        let fresh = LanguagePreferences::initial(true);
        assert_eq!(
            LanguagePreferences::from_stored(fresh.stored()),
            Some(fresh.clone())
        );
        assert!(LanguagePreferences::from_stored(serde_json::json!({"version": 2})).is_none());
        assert_eq!(
            resolve(&fresh, Some("de-DE"), Some("fr-FR"), true, 0).application_locale,
            "fr-FR"
        );
        assert_eq!(
            resolve(&fresh, None, None, false, 0).application_locale,
            ENGLISH
        );
    }

    #[test]
    fn game_and_manual_modes_and_speech_locale_are_independent() {
        let mut settings = LanguagePreferences::initial(true);
        settings.application_mode = ApplicationLanguageMode::Game;
        assert_eq!(
            resolve(&settings, Some("ru-RU"), Some("fr-FR"), true, 0).application_locale,
            "ru-RU"
        );
        assert_eq!(
            resolve(&settings, None, Some("fr-FR"), true, 0).application_locale,
            "fr-FR"
        );
        settings.application_mode = ApplicationLanguageMode::Manual;
        settings.application_locale = "de-DE".into();
        settings.speech_mode = SpeechLanguageMode::Manual;
        settings.speech_locale = "pt-BR".into();
        let preview = resolve(&settings, Some("ru-RU"), Some("fr-FR"), true, 1);
        assert_eq!(preview.application_locale, "de-DE");
        assert_eq!(preview.speech_locale, "pt-BR");
        assert_eq!(preview.supertonic_code, "pt");
        assert!(preview.speech_implemented);
        let public = resolve(&settings, None, None, false, 1);
        assert_eq!(public.preferred_locale, "de-DE");
        assert_eq!(public.application_locale, ENGLISH);
        assert_eq!(public.speech_locale, "pt-BR");
    }

    #[test]
    fn resolves_each_independent_language_pair_and_preserves_the_public_preview_gate() {
        let locales = [
            ("en-GB", "en"),
            ("de-DE", "de"),
            ("fr-FR", "fr"),
            ("es-ES", "es"),
            ("ru-RU", "ru"),
            ("pt-BR", "pt"),
        ];
        let mut settings = LanguagePreferences::initial(false);
        settings.speech_mode = SpeechLanguageMode::Manual;
        for (application, _) in locales {
            settings.application_locale = application.into();
            for (speech, code) in locales {
                settings.speech_locale = speech.into();
                for preview in [false, true] {
                    let state = resolve(&settings, Some("de-DE"), Some("fr-FR"), preview, 1);
                    assert_eq!(state.preferred_locale, application);
                    assert_eq!(
                        state.application_locale,
                        if preview { application } else { ENGLISH }
                    );
                    assert_eq!(state.speech_locale, speech);
                    assert_eq!(state.supertonic_code, code);
                    assert!(state.speech_implemented);
                }
            }
        }
    }

    #[test]
    fn native_messages_share_the_master_and_keep_typed_arguments() {
        assert_eq!(
            crate::speech_messages::speech_template(ENGLISH, "hull"),
            Some("Hull damage reported.")
        );
        let message = LocalizedMessage::HullIntegrity { percent: 25.0 };
        assert_eq!(
            serde_json::to_value(message).unwrap()["arguments"]["percent"],
            25.0
        );
        assert_eq!(
            LocalizedMessage::LanguageUnsupported.english_error(),
            Some("Choose a supported language")
        );
        assert_eq!(
            crate::speech_messages::Utterance::template(
                "mining.core",
                vec![("material", "Tritium {{token}}".into())]
            )
            .english(),
            "Reported asteroid core: Tritium {{token}}."
        );
    }
}
