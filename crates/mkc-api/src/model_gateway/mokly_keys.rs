//! Mokly's own Anthropic API key as a hidden login of the gateway.
//!
//! The key pays for each turn on Mokly credits. Its login ID is not a UUID, so
//! no stored login can take it. A refusal of the key marks nothing: Mokly can
//! only put a new key in place, so the gateway logs a fixed error line that an
//! alert policy matches. An invalid `MKC_ANTHROPIC_API_KEY` logs the same line
//! once, when the API composes the gateway.

use mkc_config::mokly_keys::MoklyKey;
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::turns::Agent;
use runner_sidecar::logins::{LoginRefusal, ModelCredential, ModelLogin};

use super::login_store::PostgresLoginStore;
use super::model_logins::stored_refusal;

/// The login ID of Mokly's Anthropic API key in turn tokens and turn rows.
pub(super) const MOKLY_CLAUDE_LOGIN_ID: &str = "mokly-claude";

impl PostgresLoginStore {
    /// Whether the store holds a Mokly key, so that turns can run on Mokly
    /// credits.
    pub(super) fn holds_mokly_key(&self) -> bool {
        self.mokly_key.is_some()
    }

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

/// The key that the gateway serves for the `MKC_ANTHROPIC_API_KEY` setting.
///
/// A setting with no key logs one info line. An invalid setting gives no key
/// and logs the alert line once.
pub(super) fn served_key(setting: MoklyKey) -> Option<SensitiveString> {
    match setting {
        MoklyKey::Set(secret) => Some(SensitiveString::new(secret.into_secret())),
        MoklyKey::Off => {
            tracing::info!("Mokly credits are off: MKC_ANTHROPIC_API_KEY is not set");
            None
        }
        MoklyKey::Invalid => {
            alert("invalid");
            None
        }
    }
}

/// Log the alert line of one refusal of the Mokly key by the provider.
pub(super) fn report_refusal(refusal: LoginRefusal) {
    alert(stored_refusal(refusal).as_str());
}

/// Log the alert line with the fixed class of a refusal of the Mokly key.
///
/// An alert policy matches the message, so its text never changes. The event
/// holds only the class: no key, no login ID and no turn.
fn alert(refusal: &'static str) {
    tracing::error!(refusal, "mokly key refused");
}
