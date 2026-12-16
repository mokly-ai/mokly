//! The agent, model, and effort of a session or turn.

use std::str::FromStr;

use serde::{Deserialize, Serialize};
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

/// Model alias selected in the composer.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub enum AgentModel {
    /// Claude Opus.
    #[default]
    Opus,
    /// Claude Sonnet.
    Sonnet,
    /// Claude Haiku.
    Haiku,
    /// Codex Sol.
    Sol,
    /// Codex Astra.
    Astra,
}

impl AgentModel {
    /// Stable SQL and JSON spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Opus => "opus",
            Self::Sonnet => "sonnet",
            Self::Haiku => "haiku",
            Self::Sol => "sol",
            Self::Astra => "astra",
        }
    }

    /// The agent that runs this model.
    pub fn agent(self) -> SessionAgent {
        match self {
            Self::Opus | Self::Sonnet | Self::Haiku => SessionAgent::Claude,
            Self::Sol | Self::Astra => SessionAgent::Codex,
        }
    }
}

impl FromStr for AgentModel {
    type Err = Error;

    fn from_str(value: &str) -> Result<Self, Error> {
        match value {
            "opus" => Ok(Self::Opus),
            "sonnet" => Ok(Self::Sonnet),
            "haiku" => Ok(Self::Haiku),
            "sol" => Ok(Self::Sol),
            "astra" => Ok(Self::Astra),
            _ => Err(Error::AgentModel),
        }
    }
}

/// Model effort selected in the composer.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub enum AgentEffort {
    /// Low effort.
    Low,
    /// Medium effort.
    Medium,
    /// High effort.
    #[default]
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
