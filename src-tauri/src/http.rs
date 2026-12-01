//! The one place outside-service HTTP clients start from (CODING_STANDARD.md, "Do not add a second way").

use std::time::Duration;

/// A client builder that identifies the app, with this app version, and has an overall `timeout`. Callers add
/// what is specific to their service (redirect policy, connect timeout) and call `build()`.
pub fn client(purpose: &str, timeout: Duration) -> reqwest::ClientBuilder {
    reqwest::Client::builder()
        .user_agent(user_agent(purpose))
        .timeout(timeout)
}

/// A failed outside-service request: a message for the screen, and how long to wait before asking again, when the
/// service said so or the provider's policy sets one.
#[derive(Debug)]
pub struct FetchError {
    pub message: String,
    pub retry_after: Option<i64>,
}

/// Why a response body could not be read.
#[derive(Debug, PartialEq, Eq)]
pub enum BodyError {
    /// The connection failed while the body was arriving.
    Incomplete,
    /// The body is larger than the caller accepts.
    TooLarge,
}

/// Reads a response body, refusing more than `limit` bytes, so a misbehaving service cannot exhaust memory.
pub async fn read_capped(
    response: &mut reqwest::Response,
    limit: usize,
) -> Result<Vec<u8>, BodyError> {
    if response.content_length().is_some_and(|n| n > limit as u64) {
        return Err(BodyError::TooLarge);
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| BodyError::Incomplete)? {
        if bytes.len() + chunk.len() > limit {
            return Err(BodyError::TooLarge);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

fn user_agent(purpose: &str) -> String {
    format!(
        "FrameShiftCommand/{} (read-only {purpose})",
        env!("CARGO_PKG_VERSION")
    )
}

#[cfg(test)]
mod tests {
    #[test]
    fn user_agent_names_the_current_version_and_purpose() {
        assert_eq!(
            super::user_agent("route lookup"),
            format!(
                "FrameShiftCommand/{} (read-only route lookup)",
                env!("CARGO_PKG_VERSION")
            )
        );
    }
}
