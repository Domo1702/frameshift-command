//! The error every Tauri command returns: a stable code the front end and integrations can act on, the English
//! message, and for a failure the commander can act on its `LocalizedMessage`, the domain-level presentation the
//! front end shows in the display language (CODING_STANDARD.md, "Consistent error contract").
//!
//! The model is mixed. Logic modules that report something the commander can act on return `CommandResult` and
//! build the error with `AppError::localized(code, message)`. Modules that only report diagnostics keep
//! `crate::db::Result` with English text, which becomes `internal` at the command boundary unless the caller gives
//! it a code with `Classify::code`. Nothing turns an `AppError` back into plain text implicitly: a caller that
//! keeps only the English message says so with `.map_err(|e| e.message)` and a `// WHY:`.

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
    /// The English message, for logs and as the fallback when `presentation` is absent; screens show `presentation`.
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
