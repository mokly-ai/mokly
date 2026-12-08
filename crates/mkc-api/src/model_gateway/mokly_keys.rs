//! Mokly's own Anthropic API key as a hidden login of the gateway.
//!
//! The key pays for each turn on Mokly credits. Its login ID is not a UUID, so
//! no stored login can take it. A refusal of the key marks nothing: Mokly can
//! only put a new key in place, so the login store logs a fixed error line
//! that an alert policy matches.

use runner_protocol::turns::Agent;
use runner_sidecar::logins::{LoginRefusal, ModelCredential, ModelLogin};

use super::login_store::PostgresLoginStore;
use super::model_logins::stored_refusal;

/// The login ID of Mokly's Anthropic API key in turn tokens and turn rows.
pub(super) const MOKLY_CLAUDE_LOGIN_ID: &str = "mokly-claude";

impl PostgresLoginStore {
    /// The Mokly key as a Claude API key at the provider's own address, or
    /// `None` while the API holds no key.
    pub(super) fn mokly_login(&self) -> Option<ModelLogin> {
        let key = self.mokly_key.clone()?;
        Some(ModelLogin {
            agent: Agent::Claude,
            upstream: None,
            credential: ModelCredential::ApiKey(key),
        })
    }
}

/// Log the alert line of one refusal of the Mokly key.
///
/// An alert policy matches the message, so its text never changes. The event
/// holds only the class of the refusal: no key, no login ID and no turn.
pub(super) fn report_refusal(refusal: LoginRefusal) {
    tracing::error!(
        refusal = stored_refusal(refusal).as_str(),
        "mokly key refused"
    );
}
