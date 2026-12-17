use super::Duration;
use crate::journal::ReadBudget;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

pub(crate) const PREF: &str = "journal_archive_v1";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[ts(export)]
pub(crate) enum ArchiveProfile {
    Eco,
    #[default]
    Balanced,
    Performance,
}

impl ArchiveProfile {
    pub(super) fn budget(self) -> ReadBudget {
        match self {
            Self::Eco => ReadBudget {
                millis: 8,
                ..ReadBudget::LIVE
            },
            Self::Balanced => ReadBudget {
                records: 384,
                bytes: 256 * 1024,
                millis: 12,
            },
            Self::Performance => ReadBudget {
                records: 512,
                bytes: 384 * 1024,
                millis: 12,
            },
        }
    }

    pub(super) fn interval(self) -> Duration {
        Duration::from_millis(match self {
            Self::Eco => 30,
            Self::Balanced => 0,
            Self::Performance => 0,
        })
    }

    pub(crate) fn polling_delay(self) -> Duration {
        Duration::from_millis(match self {
            Self::Eco => 10,
            Self::Balanced => 2,
            Self::Performance => 1,
        })
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[ts(export)]
pub(crate) enum ArchiveScope {
    #[default]
    All,
    Last12Months,
    Last30Days,
    CurrentSession,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(default)]
#[ts(export)]
pub(crate) struct JournalSettings {
    pub(crate) profile: ArchiveProfile,
    pub(crate) scope: ArchiveScope,
    pub(crate) auto_resume: bool,
    pub(crate) paused: bool,
}

impl Default for JournalSettings {
    fn default() -> Self {
        Self {
            profile: ArchiveProfile::Balanced,
            scope: ArchiveScope::All,
            auto_resume: true,
            paused: false,
        }
    }
}

#[derive(Clone, Copy, Deserialize, TS)]
#[serde(tag = "action")]
#[ts(export)]
pub(crate) enum JournalSettingsChange {
    Configure {
        profile: ArchiveProfile,
        scope: ArchiveScope,
        auto_resume: bool,
    },
    Pause,
    Resume,
    Retry,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct ArchiveControl {
    pub(crate) settings: JournalSettings,
    pub(crate) resumes: u64,
    pub(crate) retries: u64,
}

impl ArchiveControl {
    pub(crate) fn apply(&mut self, change: JournalSettingsChange) {
        match change {
            JournalSettingsChange::Configure {
                profile,
                scope,
                auto_resume,
            } => {
                self.settings.profile = profile;
                self.settings.scope = scope;
                self.settings.auto_resume = auto_resume;
            }
            JournalSettingsChange::Pause => self.settings.paused = true,
            JournalSettingsChange::Resume => {
                self.settings.paused = false;
                self.resumes = self.resumes.wrapping_add(1);
            }
            JournalSettingsChange::Retry => self.retries = self.retries.wrapping_add(1),
        }
    }
}
