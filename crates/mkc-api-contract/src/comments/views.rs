//! Thread and comment responses.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::anchor::Anchor;

/// A thread with its original anchor, comments and action permissions.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CommentThread {
    /// Thread ID.
    pub id: Uuid,
    /// Branch of the thread's scope.
    pub branch: String,
    /// Pull request of the thread's scope, or null for a branch thread.
    #[schema(required, minimum = 1)]
    pub pull_request: Option<i64>,
    /// Original anchor.
    pub anchor: Anchor,
    #[expect(
        missing_docs,
        reason = "the inline thread state schema describes this field"
    )]
    #[schema(inline)]
    pub state: CommentThreadState,
    /// The stored pull request state when it makes the thread read-only. Null otherwise.
    #[schema(required, inline)]
    pub read_only: Option<CommentThreadReadOnly>,
    /// Version of the thread. Each write to it or a comment in it raises this value.
    #[schema(minimum = 1, maximum = 9007199254740991.0)]
    pub version: i64,
    /// ID of the member who started the thread. Null when the account is gone.
    #[schema(required)]
    pub author_id: Option<Uuid>,
    /// Name of the member who started the thread. Null when the account is gone.
    #[schema(required)]
    pub author_name: Option<String>,
    /// Comments in creation order, oldest first, with tombstones in place.
    #[schema(min_items = 1)]
    pub comments: Vec<Comment>,
    /// True when the caller can write comments and the thread is writable.
    pub can_reply: bool,
    /// True when the caller can reply and either is the thread author or has project administration.
    pub can_resolve: bool,
}

/// The current state of a thread.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum CommentThreadState {
    /// Open conversation.
    Open,
    /// Resolved conversation.
    Resolved,
}

/// The stored pull request state that prevents writes to a thread.
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum CommentThreadReadOnly {
    /// The pull request was merged.
    Merged,
    /// The pull request was closed without a merge.
    Closed,
}

/// A comment in a thread, including a tombstone for a deleted first comment.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Comment {
    /// Comment ID.
    pub id: Uuid,
    /// Author ID. Null for a deleted comment or when the account is gone.
    #[schema(required)]
    pub author_id: Option<Uuid>,
    /// Author name. Null for a deleted comment or when the account is gone.
    #[schema(required)]
    pub author_name: Option<String>,
    /// Trimmed plain text. Empty for a deleted comment.
    #[schema(max_length = 5000)]
    pub body: String,
    /// Creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last edit time in UTC. Equal to `createdAt` for a deleted or never-edited comment.
    pub updated_at: DateTime<Utc>,
    /// Whether the comment is a tombstone.
    pub deleted: bool,
    /// Version of the comment. Each edit raises this value.
    #[schema(minimum = 1, maximum = 9007199254740991.0)]
    pub version: i64,
    /// True for the author of a comment with text on a writable thread. A bearer also needs `reviews:write`.
    pub can_edit: bool,
    /// True for the author and for a project administrator of a comment with text, also on a read-only thread. A bearer also needs `reviews:write`.
    pub can_delete: bool,
}
