//! Where the app keeps service credentials: the operating system's credential store, under one service name per
//! build. Preview and stable builds stay separate (AGENTS.md: Preview uses the combined Preview identity).

use crate::error::CommandResult as Result;

const SERVICE: &str = if cfg!(feature = "preview") {
    "com.frameshift.command.preview"
} else {
    "com.frameshift.command"
};

/// The credential stored for `account` (for example "OpenAI") under this build's service name.
pub fn entry(account: &str) -> Result<keyring::Entry> {
    keyring::Entry::new(SERVICE, account).map_err(|_| {
        crate::error::AppError::localized(
            crate::error::ErrorCode::Unavailable,
            crate::localization::LocalizedMessage::CredentialsUnavailable,
        )
    })
}

/// The Preview OpenAI key used to live under the retired per-feature identity.
const LEGACY_PREVIEW_AI_SERVICE: &str = "com.frameshift.command.engineering-preview";

/// Moves a Preview OpenAI key from the retired identity to the combined Preview identity, once. Does nothing in
/// stable builds, when there is no old key, or when a key already exists under the new identity (which is kept).
pub fn migrate_legacy_preview_ai_key() {
    if !cfg!(feature = "preview") {
        return;
    }
    let (Ok(current), Ok(legacy)) = (
        entry("OpenAI"),
        keyring::Entry::new(LEGACY_PREVIEW_AI_SERVICE, "OpenAI"),
    ) else {
        return;
    };
    if let Err(error) = move_credential(&legacy, &current) {
        tracing::warn!(%error, "Could not move the Preview OpenAI key to the combined Preview identity");
    }
}

fn move_credential(
    from: &keyring::Entry,
    to: &keyring::Entry,
) -> std::result::Result<(), keyring::Error> {
    let secret = match from.get_password() {
        Ok(secret) => secret,
        Err(keyring::Error::NoEntry) => return Ok(()),
        Err(error) => return Err(error),
    };
    match to.get_password() {
        Ok(_) => {}
        Err(keyring::Error::NoEntry) => to.set_password(&secret)?,
        Err(error) => return Err(error),
    }
    from.delete_credential()
}

#[cfg(test)]
mod tests {
    use super::move_credential;
    use keyring::{mock, Entry, Error};

    fn mock_entry(account: &str) -> Entry {
        let credential = mock::default_credential_builder()
            .build(None, "test", account)
            .unwrap();
        Entry::new_with_credential(credential)
    }

    #[test]
    fn moves_an_old_key_once_and_never_overwrites_a_new_one() {
        let (old, new) = (mock_entry("old"), mock_entry("new"));
        old.set_password("sk-old").unwrap();
        move_credential(&old, &new).unwrap();
        assert_eq!(new.get_password().unwrap(), "sk-old");
        assert!(matches!(old.get_password(), Err(Error::NoEntry)));
        move_credential(&old, &new).unwrap();
        assert_eq!(
            new.get_password().unwrap(),
            "sk-old",
            "nothing left to move"
        );

        let (old, new) = (mock_entry("old"), mock_entry("new"));
        old.set_password("sk-old").unwrap();
        new.set_password("sk-new").unwrap();
        move_credential(&old, &new).unwrap();
        assert_eq!(
            new.get_password().unwrap(),
            "sk-new",
            "an existing key wins"
        );
        assert!(matches!(old.get_password(), Err(Error::NoEntry)));
    }
}
