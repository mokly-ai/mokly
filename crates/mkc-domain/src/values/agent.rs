//! The agent, model, and effort of a session or turn.

use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Deserializer, Serialize};
#[cfg(feature = "openapi")]
use utoipa::ToSchema;

use super::Error;

/// Agent of a session or login.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub enum SessionAgent {
    /// Claude.
    Claude,
    /// Codex.
    Codex,
}

/// The most bytes of a model ID.
pub const AGENT_MODEL_ID_MAX_LENGTH: usize = 128;

/// The full ID of a model, which the agent program gets unchanged, such as
/// `claude-opus-5-5` or `gpt-6.2-sol`.
///
/// The value holds 1 to 128 UTF-8 bytes with no control characters. The
/// deployment's model list, which this crate does not know, gives the agent of
/// each model ID.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(transparent)]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
#[cfg_attr(
    feature = "openapi",
    schema(
        description = "The full ID of a model of the deployment's model list, which the agent program gets unchanged: 1 to 128 UTF-8 bytes with no control characters.",
        min_length = 1,
        max_length = 128,
        pattern = "^[^\\x00-\\x1F\\x7F-\\x9F]+$"
    )
)]
pub struct AgentModelId(String);

impl AgentModelId {
    /// Read the model ID.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Consume the value into its stored spelling.
    pub fn into_string(self) -> String {
        self.0
    }
}

impl fmt::Display for AgentModelId {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl FromStr for AgentModelId {
    type Err = Error;

    fn from_str(value: &str) -> Result<Self, Error> {
        let valid = (1..=AGENT_MODEL_ID_MAX_LENGTH).contains(&value.len())
            && !value.chars().any(char::is_control);
        valid
            .then(|| Self(value.to_owned()))
            .ok_or(Error::AgentModelId)
    }
}

impl<'de> Deserialize<'de> for AgentModelId {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        match String::deserialize(deserializer)?.parse() {
            Ok(model) => Ok(model),
            Err(error) => Err(serde::de::Error::custom(error)),
        }
    }
}

/// Model effort selected in the composer.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub enum AgentEffort {
    /// Low effort.
    Low,
    /// Medium effort.
    Medium,
    /// High effort.
    High,
    /// Extra-high effort.
    Xhigh,
    /// Maximum effort.
    Max,
}

impl AgentEffort {
    /// Stable SQL and JSON spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Low => "low",
            Self::Medium => "medium",
            Self::High => "high",
            Self::Xhigh => "xhigh",
            Self::Max => "max",
        }
    }
}

impl FromStr for AgentEffort {
    type Err = Error;

    fn from_str(value: &str) -> Result<Self, Error> {
        match value {
            "low" => Ok(Self::Low),
            "medium" => Ok(Self::Medium),
            "high" => Ok(Self::High),
            "xhigh" => Ok(Self::Xhigh),
            "max" => Ok(Self::Max),
            _ => Err(Error::AgentEffort),
        }
    }
}
