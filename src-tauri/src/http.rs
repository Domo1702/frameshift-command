//! The one place outside-service HTTP clients start from (CODING_STANDARD.md, "Do not add a second way").

use std::time::Duration;

/// A client builder that identifies the app, with this app version, and has an overall `timeout`. Callers add
/// what is specific to their service (redirect policy, connect timeout) and call `build()`.
pub fn client(purpose: &str, timeout: Duration) -> reqwest::ClientBuilder {
    reqwest::Client::builder()
        .user_agent(user_agent(purpose))
        .timeout(timeout)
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
