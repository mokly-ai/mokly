//! Responses of the thread routes.

use chrono::{DateTime, Utc};
use mkc_domain::ids::UserId;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::agent_sessions::views::{AgentBranchView, AgentSessionView};

/// A named piece of active work, which stands for one branch.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Thread)]
pub struct ThreadView {
    /// The thread's UUID.
    pub id: Uuid,
    /// Eight characters from `a` to `z` and `0` to `9`, unique in the project. It never changes.
    #[schema(min_length = 8, max_length = 8, pattern = "^[a-z0-9]{8}$")]
    pub short_id: String,
    /// The title, which can differ from the branch name.
    #[schema(min_length = 1, max_length = 120)]
    pub title: String,
    /// The branch of the project's linked repository.
    pub branch: String,
    /// The branch that Mokly made the thread's branch from. Null for a thread of an existing
    /// branch, and after a change of the branch.
    #[schema(required)]
    pub start_branch: Option<String>,
    /// The person who made the thread, or null when that account is gone.
    #[schema(required, value_type = Option<Uuid>)]
    pub created_by_id: Option<UserId>,
    /// The name of that person, or null when that account is gone.
    #[schema(required)]
    pub created_by_name: Option<String>,
    /// When the thread was made.
    #[schema(format = DateTime)]
    pub created_at: DateTime<Utc>,
    /// The newest of the thread's creation, pushes, messages to Claude and comments.
    #[schema(format = DateTime)]
    pub activity_at: DateTime<Utc>,
    /// When a person archived the thread, or null.
    #[schema(required, format = DateTime)]
    pub archived_at: Option<DateTime<Utc>>,
    /// Whether a turn runs in a session of the branch.
    pub working: bool,
}

/// A new thread, with what its first message made.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreatedThread {
    /// The new thread.
    pub thread: ThreadView,
    /// The agent branch, or null without a message.
    #[schema(required)]
    pub branch: Option<AgentBranchView>,
    /// The first session of the branch, or null without a message.
    #[schema(required)]
    pub session: Option<AgentSessionView>,
}
