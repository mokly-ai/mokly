//! The Start from list of the New branch dialog: the branches of the project's
//! linked repository from which a member starts an agent branch.
//!
//! The default branch comes first, even without an observed head. A search
//! keeps the names that contain its text, ignoring case. It puts the
//! bytewise exact name directly after a matching default branch. The other
//! observed branches with a head follow, newest commit first, with missing
//! commit dates last and ties ordered by name. A project with no linked
//! repository gets an empty page. The cursor binds the project and the search.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::start_branch::StartBranch;
use mkc_store_interface::store::Queries;
use serde::Serialize;
use utoipa::ToSchema;

use crate::endpoints::query_values;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::pagination::parse_limit;
use crate::payload::{Page, Payload, Reply};
use crate::viewer::cursor::{self, Key, Scope};
use crate::viewer::input::valid_branch;

use super::service::ProjectMember;

/// One branch from which a member can start an agent branch.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = StartBranch)]
pub(crate) struct StartBranchView {
    /// The branch name.
    name: String,
    /// Whether the branch is the default branch of the linked repository.
    default: bool,
    /// The committer date of the branch's head commit, or null when the API
    /// holds no date for it.
    #[schema(required, format = DateTime)]
    committed_at: Option<DateTime<Utc>>,
}

impl From<StartBranch> for StartBranchView {
    fn from(branch: StartBranch) -> Self {
        Self {
            name: branch.name,
            default: branch.is_default,
            committed_at: branch.committed_at,
        }
    }
}

/// The search, the cursor and the limit of one Start from page.
pub(crate) struct StartBranchQuery {
    scope: Scope,
    search: Option<String>,
    after: Option<StartBranch>,
    limit: usize,
}

impl StartBranchQuery {
    /// Read `search`, `cursor` and `limit`, and refuse any other field.
    pub(super) fn parse(project: ProjectId, query: &str) -> Result<Self> {
        let mut fields = query_values(query)?;
        let search = fields.remove("search");
        if search.as_deref().is_some_and(|text| !valid_branch(text)) {
            return Err(ApiError::ValidationFailed);
        }
        let scope = Scope::StartBranches(project, search.clone());
        let after = match fields.remove("cursor") {
            Some(value) => match cursor::decode(&value, &scope)? {
                Key::StartBranch(key) => Some(key),
                _ => return Err(ApiError::ValidationFailed),
            },
            None => None,
        };
        let limit = fields
            .remove("limit")
            .map(|value| parse_limit(&value))
            .transpose()?
            .unwrap_or(50);
        if !fields.is_empty() {
            return Err(ApiError::ValidationFailed);
        }
        Ok(Self {
            scope,
            search,
            after,
            limit,
        })
    }
}

impl ProjectMember<'_> {
    /// Read one page of the project's start branches.
    pub(super) fn start_branches(
        &self,
        queries: &mut dyn Queries,
        query: &StartBranchQuery,
    ) -> Result<Reply> {
        let rows = queries
            .start_branches(
                self.project().id,
                query.search.as_deref(),
                query.after.as_ref(),
                query.limit as i64 + 1,
            )
            .context("read start branches")?;
        let page = cursor::page(rows, query.limit, &query.scope, |row| {
            Key::StartBranch(row.clone())
        })?;
        Ok(Reply::ok(Payload::StartBranches(Page {
            items: page.items.into_iter().map(Into::into).collect(),
            next_cursor: page.next_cursor,
        })))
    }
}
