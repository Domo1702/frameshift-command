//! The error every Tauri command returns: a stable code the front end can act on, and the message it shows
//! (CODING_STANDARD.md, "Consistent error contract"). Modules keep using `crate::db::Result` with string
//! messages; a plain message becomes `internal` until its module classifies it.

use serde::Serialize;

/// What kind of failure a command reports. Stable: the front end and integrations may branch on it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, ts_rs::TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum ErrorCode {
    /// The request cannot be accepted as given.
    InvalidInput,
    /// What was asked for does not exist.
    NotFound,
    /// A consent or opt-in is needed first.
    ConsentRequired,
    /// Not available during the simulated replay.
    ReplayActive,
    /// The context changed while the request ran; asking again is fine.
    StateChanged,
    /// Too soon after the last request; retry shortly.
    Throttled,
    /// A service, network or operating-system facility is not available.
    Unavailable,
    /// A valid request that the rules refuse.
    Refused,
    /// The local database failed.
    Storage,
    /// Not classified yet.
    Internal,
}

#[derive(Clone, Debug, PartialEq, Serialize, ts_rs::TS)]
#[ts(export)]
pub struct AppError {
    pub code: ErrorCode,
    /// What the commander sees.
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub presentation: Option<crate::localization::LocalizedMessage>,
}

impl AppError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            presentation: None,
        }
    }

    /// A user-facing error the front end shows in the display language; `message` keeps its English text.
    pub(crate) fn localized(
        code: ErrorCode,
        presentation: crate::localization::LocalizedMessage,
    ) -> Self {
        Self {
            code,
            message: presentation.english_error(),
            presentation: Some(presentation),
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

/// A message from a module that has not classified its errors yet.
impl From<String> for AppError {
    fn from(message: String) -> Self {
        Self::new(ErrorCode::Internal, message)
    }
}

impl From<&str> for AppError {
    fn from(message: &str) -> Self {
        Self::new(ErrorCode::Internal, message)
    }
}

/// A localized message from a module that has not classified its errors yet.
impl From<crate::localization::LocalizedMessage> for AppError {
    fn from(presentation: crate::localization::LocalizedMessage) -> Self {
        Self::localized(ErrorCode::Internal, presentation)
    }
}

/// Lets a module that still reports plain text pass a localized error on; the English message is kept.
impl From<AppError> for String {
    fn from(error: AppError) -> Self {
        error.message
    }
}

/// What every Tauri command returns.
pub type CommandResult<T> = Result<T, AppError>;

/// Gives a module's error its code: `navigation::action(..).code(ErrorCode::Refused)?`. A localized error keeps
/// its presentation.
pub trait Classify<T> {
    fn code(self, code: ErrorCode) -> CommandResult<T>;
}

impl<T, E: Into<AppError>> Classify<T> for Result<T, E> {
    fn code(self, code: ErrorCode) -> CommandResult<T> {
        self.map_err(|error| AppError {
            code,
            ..error.into()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn errors_reach_the_front_end_as_code_and_message() {
        let error = AppError::new(ErrorCode::ConsentRequired, "Enable Spansh in Settings");
        assert_eq!(
            serde_json::to_value(&error).unwrap(),
            serde_json::json!({"code":"consent_required","message":"Enable Spansh in Settings"})
        );
        assert_eq!(
            AppError::from("Database lock failed").code,
            ErrorCode::Internal
        );
        assert_eq!(error.to_string(), "Enable Spansh in Settings");
    }

    #[test]
    fn localized_errors_carry_english_text_and_keep_their_presentation_when_classified() {
        use crate::localization::LocalizedMessage;
        let error = AppError::localized(
            ErrorCode::InvalidInput,
            LocalizedMessage::LanguageUnsupported,
        );
        assert_eq!(error.message, "Choose a supported language");
        let value = serde_json::to_value(&error).unwrap();
        assert_eq!(
            value["presentation"]["messageKey"],
            "errors:language.unsupported"
        );
        let classified: CommandResult<()> = Err::<(), _>(error.clone()).code(ErrorCode::Refused);
        let classified = classified.unwrap_err();
        assert_eq!(classified.code, ErrorCode::Refused);
        assert_eq!(classified.presentation, error.presentation);
        assert_eq!(
            Err::<(), _>("Database unavailable")
                .code(ErrorCode::Storage)
                .unwrap_err(),
            AppError::new(ErrorCode::Storage, "Database unavailable")
        );
    }
}
