//! A member's newest-first page of agent branches in one project.

use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_branch_list::AgentBranchKey;
use mkc_store_interface::store::Queries;

use crate::endpoints::query_values;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::pagination::parse_limit;
use crate::payload::{Page, Payload, Reply};
use crate::viewer::cursor::{self, Key, Scope};

use super::service::ProjectMember;

/// The cursor and the limit of one agent branch page.
pub(crate) struct BranchListQuery {
    scope: Scope,
    after: Option<AgentBranchKey>,
    limit: usize,
}

impl BranchListQuery {
    /// Parse the page options and bind the cursor to this project's agent branch list.
    pub(super) fn parse(project: ProjectId, query: &str) -> Result<Self> {
        let mut fields = query_values(query)?;
        let scope = Scope::AgentBranches(project);
        let after = match fields.remove("cursor") {
            Some(value) => match cursor::decode(&value, &scope)? {
                Key::AgentBranch(key) => Some(key),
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
            after,
            limit,
        })
    }
}

impl ProjectMember<'_> {
    /// Read the requested page with the facts of the single branch read.
    pub(super) fn list_branches(
        &self,
        queries: &mut dyn Queries,
        query: &BranchListQuery,
    ) -> Result<Reply> {
        let rows = queries
            .agent_branches(self.project().id, query.after, query.limit as i64 + 1)
            .context("read project agent branches")?;
        let page = cursor::page(rows, query.limit, &query.scope, |row| {
            Key::AgentBranch(row.key())
        })?;
        Ok(Reply::ok(Payload::AgentBranches(Page {
            items: page.items.into_iter().map(Into::into).collect(),
            next_cursor: page.next_cursor,
        })))
    }
}
