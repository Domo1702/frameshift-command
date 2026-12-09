//! Language-independent announcement copy, rendered only when the speech worker dispatches it.
use crate::localization::speech_locale;
#[cfg(any(feature = "desktop", test))]
use crate::localization::ENGLISH;
use serde_json::Value;
use std::{collections::BTreeMap, sync::LazyLock};

static CATALOGUES: LazyLock<BTreeMap<&str, Value>> = LazyLock::new(|| {
    macro_rules! catalogue {
        ($id:literal) => {
            (
                $id,
                serde_json::from_str(include_str!(concat!(
                    "../../src/localization/locales/",
                    $id,
                    "/speech.json"
                )))
                .expect("validated speech catalogue"),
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

#[derive(Clone, Debug)]
pub(crate) enum Utterance {
    Template(&'static str, Vec<(&'static str, Utterance)>),
    Text(String),
    Number(u64),
    Sequence(Vec<Utterance>),
    Term(crate::speech_terms::Term),
}

impl From<String> for Utterance {
    fn from(value: String) -> Self {
        Self::Text(value)
    }
}

impl From<&str> for Utterance {
    fn from(value: &str) -> Self {
        Self::Text(value.into())
    }
}

impl Utterance {
    pub(crate) fn key(key: &'static str) -> Self {
        Self::Template(key, Vec::new())
    }

    pub(crate) fn template(key: &'static str, args: Vec<(&'static str, Self)>) -> Self {
        Self::Template(key, args)
    }

    pub(crate) fn render(&self, locale: &str) -> Result<String, String> {
        match self {
            Self::Text(text) => Ok(text.clone()),
            Self::Number(number) => Ok(number.to_string()),
            Self::Term(term) => term.render(locale),
            Self::Sequence(parts) => {
                let mut text = String::new();
                for part in parts {
                    text.push_str(&part.render(locale)?);
                }
                Ok(text)
            }
            Self::Template(key, args) => {
                let template = speech_template(locale, key)
                    .ok_or_else(|| format!("Speech message {key} is unavailable for {locale}."))?;
                let mut parts = template.split("{{");
                let mut text = parts.next().unwrap_or_default().to_owned();
                for part in parts {
                    let (name, tail) = part
                        .split_once("}}")
                        .ok_or_else(|| format!("Invalid speech message {key}."))?;
                    let argument = args
                        .iter()
                        .find(|(argument, _)| *argument == name)
                        .ok_or_else(|| {
                            format!("Speech message {key} is missing argument {name}.")
                        })?;
                    text.push_str(&argument.1.render(locale)?);
                    text.push_str(tail);
                }
                Ok(text)
            }
        }
    }

    #[cfg(test)]
    pub(crate) fn english(&self) -> String {
        self.render(ENGLISH).unwrap()
    }
}

pub(crate) fn speech_template(locale: &str, key: &str) -> Option<&'static str> {
    key.split('.')
        .try_fold(CATALOGUES.get(locale)?, |value, segment| value.get(segment))?
        .as_str()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct SpeechLocale {
    pub(crate) id: &'static str,
    pub(crate) code: &'static str,
}

impl SpeechLocale {
    pub(crate) fn resolve(id: &str) -> Option<Self> {
        let (id, code) = speech_locale(id)?;
        CATALOGUES.contains_key(id).then_some(Self { id, code })
    }

    #[cfg(any(feature = "desktop", test))]
    pub(crate) fn english() -> Self {
        Self::resolve(ENGLISH).expect("English speech locale is registered")
    }
}

/// Keep decimal points and proper-name punctuation. A sentence stop becomes a pause
/// because the model can otherwise speak a literal "dot".
#[cfg(any(feature = "desktop", test))]
pub(crate) fn normalize(text: &str) -> String {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    text.trim_end_matches('.').replace(". ", ", ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::speech_terms::Term;

    #[test]
    fn speech_has_a_distinct_registry_language_and_no_english_sentence_fallback() {
        for (locale, code) in [
            ("en-GB", "en"),
            ("de-DE", "de"),
            ("fr-FR", "fr"),
            ("es-ES", "es"),
            ("ru-RU", "ru"),
            ("pt-BR", "pt"),
        ] {
            assert_eq!(SpeechLocale::resolve(locale).unwrap().code, code);
            assert!(Utterance::key("preview.system").render(locale).is_ok());
            assert!(Utterance::key("preview.absent").render(locale).is_err());
            assert!(Utterance::key("mining.core").render(locale).is_err());
        }
        assert!(SpeechLocale::resolve("en-US").is_none());
    }

    #[test]
    fn named_arguments_keep_unicode_and_use_shared_mining_and_species_names() {
        let line = Utterance::template(
            "mining.core",
            vec![("material", Utterance::Term(Term::mining("Platinum".into())))],
        );
        assert!(line.render("en-GB").unwrap().contains("Platinum"));
        assert!(line.render("ru-RU").unwrap().contains("Платина"));
        assert_eq!(
            Term::species("aleoids_01".into()).render("ru-RU").unwrap(),
            "Aleoida Arcus"
        );
        assert!(Term::mining("<unsafe>".into()).render("fr-FR").is_err());
        assert_eq!(
            normalize("Dépôt : 12,5. À vérifier."),
            "Dépôt : 12,5, À vérifier"
        );
        assert_eq!(normalize("Range 12.5. Verify."), "Range 12.5, Verify");
    }
}
