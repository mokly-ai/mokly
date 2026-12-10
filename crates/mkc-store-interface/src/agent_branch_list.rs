//! The complete sort key of a project's agent branch list.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::agent_sessions::AgentBranchRead;

/// The descending creation time and ID that place a branch in its project list.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AgentBranchKey {
    /// Branch creation time.
    pub created_at: DateTime<Utc>,
    /// Branch ID to break ties.
    pub id: Uuid,
}

impl AgentBranchRead {
    /// Return the key of this row for the next list page.
    pub fn key(&self) -> AgentBranchKey {
        AgentBranchKey {
            created_at: self.branch.created_at,
            id: self.branch.id,
        }
    }
}
