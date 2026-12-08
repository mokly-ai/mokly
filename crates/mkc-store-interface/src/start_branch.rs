//! The branches of a project's linked repository from which an agent branch starts.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use serde::{Deserialize, Serialize};

use crate::error::Result;

/// One start branch, which is also its complete ordering key.
///
/// The default branch comes first. The other branches follow, newest head
/// commit first, then the branches with no commit date, then by name.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StartBranch {
    /// Whether the branch is the linked repository's default branch.
    pub is_default: bool,
    /// Committer date of the branch's head commit; absent when the API holds
    /// no date, such as for a default branch that it never observed or a
    /// branch saved before it kept the date.
    pub committed_at: Option<DateTime<Utc>>,
    /// Branch name, including any slashes.
    pub name: String,
}

/// Start-branch reads used inside the caller's transaction.
#[unimock::unimock(api = StartBranchesMock)]
pub trait StartBranches {
    /// Read at most `limit` start branches of the project after `after`.
    ///
    /// A `search` keeps the names that contain it, ignoring case. A project
    /// with no linked repository has no start branch.
    fn start_branches(
        &mut self,
        project: ProjectId,
        search: Option<&str>,
        after: Option<&StartBranch>,
        limit: i64,
    ) -> Result<Vec<StartBranch>>;
}
