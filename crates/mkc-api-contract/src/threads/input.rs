//! Strict command bodies that make, open and change a thread.

use mkc_domain::values::{AgentEffort, AgentModel};
use serde::Deserialize;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::agent_sessions::context::AgentMessageContext;
use crate::error::{ApiError, Result};
use crate::input::deserialize_present;

/// The most Unicode scalar values that a title holds.
pub const MAX_TITLE_CHARACTERS: usize = 120;

/// Make a thread and its branch. Give `title`, `message` or both.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateThread {
    /// 1 to 120 characters after a trim. Each run of white space becomes one space.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, min_length = 1)]
    pub title: Option<String>,
    /// The first message to Claude. Non-empty after trimming whitespace.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, min_length = 1)]
    pub message: Option<String>,
    /// The branch from which Mokly makes the thread's branch: a valid Git branch name of at most
    /// 255 UTF-8 bytes. Defaults to the default branch.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, min_length = 1, max_length = 255)]
    pub start_branch: Option<String>,
    /// IDs of attachments in message order. Only with a message.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub attachments: Option<Vec<Uuid>>,
    /// Model of the message. Defaults to opus. Only with a message.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub model: Option<AgentModel>,
    /// Effort of the message. Defaults to high. Only with a message.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub effort: Option<AgentEffort>,
    /// What the stage showed at the send. Only with a message.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub context: Option<AgentMessageContext>,
}

/// Open the thread of an existing branch. Give exactly one of `branch` and `pullRequest`.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OpenThread {
    /// A branch that the project lists, other than its default branch.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, min_length = 1, max_length = 255)]
    pub branch: Option<String>,
    /// The number of a pull request that the project lists and that no fork sent.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, minimum = 1)]
    pub pull_request: Option<i64>,
}

/// The branch or the pull request that a person opens.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum OpenedReference {
    /// A branch by its name.
    Branch(String),
    /// A pull request by its number.
    PullRequest(i64),
}

/// Change a thread. Give one or more fields.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateThread {
    /// 1 to 120 characters after a trim. Each run of white space becomes one space.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, min_length = 1)]
    pub title: Option<String>,
    /// A branch that the project lists, other than its default branch.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false, min_length = 1, max_length = 255)]
    pub branch: Option<String>,
    /// True to archive the thread, false to restore it.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[schema(required = false, nullable = false)]
    pub archived: Option<bool>,
}

impl CreateThread {
    /// Check the fields that depend on each other, and give the body with its title in the
    /// stored form. The server checks the names, the attachments and the context.
    pub fn validated(mut self) -> Result<Self> {
        self.title = self.title.as_deref().map(stored_title).transpose()?;
        match &self.message {
            Some(message) if message.trim().is_empty() => Err(ApiError::ValidationFailed),
            Some(_) => Ok(self),
            None if self.title.is_none()
                || self.attachments.is_some()
                || self.model.is_some()
                || self.effort.is_some()
                || self.context.is_some() =>
            {
                Err(ApiError::ValidationFailed)
            }
            None => Ok(self),
        }
    }
}

impl OpenThread {
    /// The one reference that the body names.
    pub fn reference(self) -> Result<OpenedReference> {
        match (self.branch, self.pull_request) {
            (Some(name), None) => Ok(OpenedReference::Branch(name)),
            (None, Some(number)) if number > 0 => Ok(OpenedReference::PullRequest(number)),
            _ => Err(ApiError::ValidationFailed),
        }
    }
}

impl UpdateThread {
    /// Refuse a body with no field, and give the body with its title in the stored form.
    pub fn validated(mut self) -> Result<Self> {
        if self.title.is_none() && self.branch.is_none() && self.archived.is_none() {
            return Err(ApiError::ValidationFailed);
        }
        self.title = self.title.as_deref().map(stored_title).transpose()?;
        Ok(self)
    }
}

/// A title as the store keeps it: trimmed, with one space for each run of white space.
fn stored_title(title: &str) -> Result<String> {
    let title = title.split_whitespace().collect::<Vec<_>>().join(" ");
    if title.is_empty()
        || title.chars().count() > MAX_TITLE_CHARACTERS
        || title.chars().any(char::is_control)
    {
        return Err(ApiError::ValidationFailed);
    }
    Ok(title)
}

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
