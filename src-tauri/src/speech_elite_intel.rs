//! Speaking through Elite Intel (`docs/ELITE-INTEL.md`, "Speech"). FrameShift's scheduler still decides what is
//! said; this hands Elite Intel one line at a time and learns when it has finished. The main window carries each
//! request over the Elite Intel socket and reports back, so this module only keeps the state of the one line.
use crate::speech_messages::SpeechLocale;
use crate::voice_core::Job;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// What the main window sends to Elite Intel for the speech worker.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum EliteIntelSpeechRequest {
    Announce {
        id: String,
        text: String,
        lang: String,
        critical: bool,
        /// The line's category (`CATEGORIES` in `voice_core.rs`). Elite Intel skips the ones it narrates itself,
        /// exobiology, and reports them finished at once.
        category: String,
    },
    Cancel {
        id: String,
    },
}

/// How a line handed to the main window for Elite Intel ended, as the main window reports it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum EliteIntelLineOutcome {
    /// Spoken to the end, cut short or cancelled.
    Finished,
    /// Elite Intel refused the line or could not speak it.
    Failed,
    /// The connection closed before Elite Intel reported the line finished, so whether it was heard is unknown.
    Disconnected,
    /// The line never reached Elite Intel, because it stopped being ready before the line arrived. Nothing was
    /// sent, so the line can still be spoken locally.
    Undelivered,
}

/// The `lang` Elite Intel reads a line in (`docs/ELITE-INTEL.md`, "Language"): the speech locale's model language,
/// except Brazilian Portuguese, which Elite Intel tells apart from European Portuguese and Supertonic does not.
pub(crate) fn elite_intel_language(locale: SpeechLocale) -> &'static str {
    match locale.id {
        "pt-BR" => "pt-BR",
        _ => locale.code,
    }
}

/// The line handed to Elite Intel, if any, and whether Elite Intel can take lines at all.
#[derive(Debug, Default)]
pub struct EliteIntelSpeech {
    ready: bool,
    sent: u64,
    line: Option<Line>,
}

#[derive(Debug)]
struct Line {
    id: String,
    critical: bool,
    finished: Option<EliteIntelLineOutcome>,
}

impl EliteIntelSpeech {
    /// True while the main window is connected to an Elite Intel that offers the speech lifecycle and the
    /// commander has chosen to speak through it.
    pub fn ready(&self) -> bool {
        self.ready
    }

    pub fn set_ready(&mut self, ready: bool) {
        self.ready = ready;
    }

    /// Hands a job's line to Elite Intel, as `text` rendered in `locale`. Tactical HUD `Critical` alerts
    /// (priority 0) are mission-critical there.
    pub(crate) fn announce(
        &mut self,
        job: &Job,
        text: String,
        locale: SpeechLocale,
    ) -> EliteIntelSpeechRequest {
        self.sent += 1;
        let id = format!("sp-{}", self.sent);
        let critical = job.script.priority == 0;
        self.line = Some(Line {
            id: id.clone(),
            critical,
            finished: None,
        });
        EliteIntelSpeechRequest::Announce {
            id,
            text,
            lang: elite_intel_language(locale).into(),
            critical,
            category: job.script.category.clone(),
        }
    }

    /// The main window reported how the current line ended. Reports for any other line are stale. A disconnected
    /// or undelivered line means Elite Intel is no longer ready, whether or not the main window has said so yet.
    pub fn finished(&mut self, id: &str, outcome: EliteIntelLineOutcome) {
        let Some(line) = self.line.as_mut().filter(|line| line.id == id) else {
            return;
        };
        line.finished = Some(outcome);
        if matches!(
            outcome,
            EliteIntelLineOutcome::Disconnected | EliteIntelLineOutcome::Undelivered
        ) {
            self.ready = false;
        }
    }

    /// The outcome of the line once it has ended. Clears the line, so each outcome is taken once.
    pub fn take_outcome(&mut self) -> Option<EliteIntelLineOutcome> {
        let outcome = self.line.as_ref()?.finished?;
        self.line = None;
        Some(outcome)
    }

    /// Withdraws the line. A critical line cannot be cancelled on Elite Intel's side, so none is sent for it;
    /// either way FrameShift stops waiting for it.
    pub fn cancel(&mut self) -> Option<EliteIntelSpeechRequest> {
        let line = self.line.take()?;
        (!line.critical && line.finished.is_none())
            .then_some(EliteIntelSpeechRequest::Cancel { id: line.id })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::voice_core::{Context, Script};

    fn job(priority: u8) -> Job {
        Job {
            preview_voice: None,
            id: "hud:1".into(),
            script: Script {
                category: "other".into(),
                kind: "hud-combat".into(),
                text: "Shields down".into(),
                priority,
                repeat: String::new(),
                due: 0,
            },
            context: Context::default(),
            created: 0,
            expires: 1,
            test: false,
            protected: false,
        }
    }

    #[test]
    fn announces_in_the_script_language_with_a_fresh_wire_id() {
        let mut speech = EliteIntelSpeech::default();
        assert_eq!(
            speech.announce(&job(1), "Shields down".into(), SpeechLocale::english()),
            EliteIntelSpeechRequest::Announce {
                id: "sp-1".into(),
                text: "Shields down".into(),
                lang: "en".into(),
                critical: false,
                category: "other".into(),
            }
        );
        let EliteIntelSpeechRequest::Announce { id, critical, .. } =
            speech.announce(&job(0), "Shields down".into(), SpeechLocale::english())
        else {
            panic!("announce must build an announcement");
        };
        assert_eq!((id.as_str(), critical), ("sp-2", true));
    }

    #[test]
    fn announces_the_rendered_line_in_the_speech_language() {
        let mut speech = EliteIntelSpeech::default();
        for (locale, lang) in [
            ("fr-FR", "fr"),
            ("de-DE", "de"),
            ("ru-RU", "ru"),
            ("pt-BR", "pt-BR"),
        ] {
            let locale = SpeechLocale::resolve(locale).expect("speech locale is registered");
            let EliteIntelSpeechRequest::Announce {
                text, lang: sent, ..
            } = speech.announce(&job(1), "Boucliers hors service".into(), locale)
            else {
                panic!("announce must build an announcement");
            };
            assert_eq!(
                (text.as_str(), sent.as_str()),
                ("Boucliers hors service", lang)
            );
        }
    }

    #[test]
    fn takes_the_outcome_of_the_current_line_once_and_ignores_stale_reports() {
        let mut speech = EliteIntelSpeech::default();
        speech.announce(&job(1), "Shields down".into(), SpeechLocale::english());
        speech.finished("sp-0", EliteIntelLineOutcome::Finished);
        assert_eq!(speech.take_outcome(), None);
        speech.finished("sp-1", EliteIntelLineOutcome::Failed);
        assert_eq!(speech.take_outcome(), Some(EliteIntelLineOutcome::Failed));
        assert_eq!(speech.take_outcome(), None);
    }

    #[test]
    fn a_line_cut_off_by_a_disconnect_means_elite_intel_is_no_longer_ready() {
        let mut speech = EliteIntelSpeech::default();
        speech.set_ready(true);
        speech.announce(&job(1), "Shields down".into(), SpeechLocale::english());
        speech.finished("sp-1", EliteIntelLineOutcome::Disconnected);
        assert!(!speech.ready());
        assert_eq!(
            speech.take_outcome(),
            Some(EliteIntelLineOutcome::Disconnected)
        );
    }

    #[test]
    fn an_undelivered_line_means_elite_intel_is_no_longer_ready() {
        let mut speech = EliteIntelSpeech::default();
        speech.set_ready(true);
        speech.announce(&job(1), "Shields down".into(), SpeechLocale::english());
        speech.finished("sp-0", EliteIntelLineOutcome::Undelivered);
        assert!(speech.ready(), "a stale report changes nothing");
        speech.finished("sp-1", EliteIntelLineOutcome::Undelivered);
        assert!(!speech.ready());
        assert_eq!(
            speech.take_outcome(),
            Some(EliteIntelLineOutcome::Undelivered)
        );
    }

    #[test]
    fn cancels_only_an_unfinished_ordinary_line() {
        let mut speech = EliteIntelSpeech::default();
        speech.announce(&job(1), "Shields down".into(), SpeechLocale::english());
        assert_eq!(
            speech.cancel(),
            Some(EliteIntelSpeechRequest::Cancel { id: "sp-1".into() })
        );
        assert_eq!(speech.cancel(), None);
        speech.announce(&job(0), "Shields down".into(), SpeechLocale::english());
        assert_eq!(speech.cancel(), None, "critical lines cannot be cancelled");
        speech.announce(&job(1), "Shields down".into(), SpeechLocale::english());
        speech.finished("sp-3", EliteIntelLineOutcome::Finished);
        assert_eq!(speech.cancel(), None, "a finished line needs no cancel");
        assert_eq!(speech.take_outcome(), None);
    }
}
