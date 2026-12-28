//! Strict command bodies for starting, replying to and changing threads.

use serde::Deserialize;
use utoipa::ToSchema;

use crate::agent_sessions::view_sandbox::ViewSandboxReference;
use crate::error::{ApiError, Result};

use super::anchor::Anchor;
use super::views::CommentThreadState;

pub(super) const MAX_JSON_INTEGER: i64 = 9_007_199_254_740_991;

/// Start a thread with its first comment.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateCommentThread {
    /// The branch or pull request where the thread starts.
    pub reference: ViewSandboxReference,
    /// The screen, view and part where the thread starts.
    pub anchor: Anchor,
    /// Plain text of 1 to 5,000 characters after trimming surrounding white space.
    #[schema(min_length = 1)]
    pub body: String,
}

/// Add a comment to a thread.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Reply {
    /// Plain text of 1 to 5,000 characters after trimming surrounding white space.
    #[schema(min_length = 1)]
    pub body: String,
}

/// Change the text of an existing comment.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateComment {
    /// Plain text of 1 to 5,000 characters after trimming surrounding white space.
    #[schema(min_length = 1)]
    pub body: String,
    /// Latest version of the comment.
    #[schema(minimum = 1, maximum = 9007199254740991.0)]
    pub version: i64,
}

/// Resolve or reopen an existing thread.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ResolveCommentThread {
    #[expect(
        missing_docs,
        reason = "the inline thread state schema describes this field"
    )]
    #[schema(inline)]
    pub state: CommentThreadState,
    /// Latest version of the thread.
    #[schema(minimum = 1, maximum = 9007199254740991.0)]
    pub version: i64,
}

/// Delete an existing comment.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DeleteComment {
    /// Latest version of the comment.
    #[schema(minimum = 1, maximum = 9007199254740991.0)]
    pub version: i64,
}

impl CreateCommentThread {
    /// Check the body, reference and anchor form.
    pub fn validate(&self) -> Result<()> {
        validate_body(&self.body)?;
        self.reference.validate()?;
        self.anchor.validate()
    }
}

impl Reply {
    /// Check the trimmed body length.
    pub fn validate(&self) -> Result<()> {
        validate_body(&self.body)
    }
}

impl UpdateComment {
    /// Check the trimmed body length and the supplied version.
    pub fn validate(&self) -> Result<()> {
        validate_body(&self.body)?;
        validate_version(self.version)
    }
}

impl ResolveCommentThread {
    /// Check the supplied version.
    pub fn validate(&self) -> Result<()> {
        validate_version(self.version)
    }
}

impl DeleteComment {
    /// Check the supplied version.
    pub fn validate(&self) -> Result<()> {
        validate_version(self.version)
    }
}

fn validate_body(body: &str) -> Result<()> {
    if !(1..=5000).contains(&body.trim().chars().count()) {
        return Err(ApiError::ValidationFailed);
    }
    Ok(())
}

fn validate_version(version: i64) -> Result<()> {
    if !(1..=MAX_JSON_INTEGER).contains(&version) {
        return Err(ApiError::ValidationFailed);
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
