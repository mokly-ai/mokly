//! The validated input of an operator read: a path ID, a list query or none.
//!
//! The dispatcher parses it only after the operator check admitted the caller, so a
//! caller who is not an operator never learns which input is valid.

use std::collections::{BTreeMap, HashMap};

use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::operator::CreationKey;
use uuid::Uuid;

use crate::error::{ApiError, Result};
use crate::operation::Operation;
use crate::operator_access::OperatorTargets;
use crate::pagination::parse_limit;
use crate::viewer::cursor::{self, Key, Scope};

/// One operator read with its validated input.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Read {
    /// The totals and the daily history.
    Overview,
    /// A page of accounts.
    Users(ListQuery),
    /// One account.
    User(UserId),
    /// A page of workspaces.
    Workspaces(ListQuery),
    /// One workspace.
    Workspace(OrganizationId),
}

/// The validated query of an operator list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct ListQuery {
    /// Case-insensitive part of the email, or of the workspace slug or name. A blank
    /// search is no search.
    pub(crate) search: Option<String>,
    /// The key of the last row of the previous page.
    pub(crate) after: Option<CreationKey>,
    /// The most rows of the page.
    pub(crate) limit: usize,
}

impl Read {
    /// Parse the path parameters and the query of an operator operation.
    pub(crate) fn parse(
        operation: Operation,
        params: &HashMap<String, String>,
        query: &str,
    ) -> Result<Self> {
        match operation {
            Operation::GetOperatorOverview => {
                no_query(query)?;
                Ok(Self::Overview)
            }
            Operation::ListOperatorUsers => {
                Ok(Self::Users(ListQuery::parse(query, Scope::OperatorUsers)?))
            }
            Operation::ListOperatorWorkspaces => Ok(Self::Workspaces(ListQuery::parse(
                query,
                Scope::OperatorWorkspaces,
            )?)),
            Operation::GetOperatorUser => {
                no_query(query)?;
                Ok(Self::User(UserId(id(params, "userId")?)))
            }
            Operation::GetOperatorWorkspace => {
                no_query(query)?;
                Ok(Self::Workspace(OrganizationId(id(params, "workspaceId")?)))
            }
            _ => Err(ApiError::OperationUnavailable),
        }
    }

    /// The records that the read opens, for its log line.
    pub(crate) fn targets(&self) -> OperatorTargets {
        match self {
            Self::Overview | Self::Users(_) | Self::Workspaces(_) => OperatorTargets::default(),
            Self::User(user) => OperatorTargets {
                user: Some(*user),
                workspace: None,
            },
            Self::Workspace(workspace) => OperatorTargets {
                user: None,
                workspace: Some(*workspace),
            },
        }
    }
}

impl ListQuery {
    /// Parse `search`, `cursor` and `limit`, each at most once. Any search is kept as given,
    /// except that an empty or blank one is no search. A cursor must come from the same list
    /// with the same search.
    fn parse(query: &str, scope: fn(Option<String>) -> Scope) -> Result<Self> {
        let mut values = BTreeMap::new();
        for (key, value) in url::form_urlencoded::parse(query.as_bytes()) {
            if values
                .insert(key.into_owned(), value.into_owned())
                .is_some()
            {
                return Err(ApiError::ValidationFailed);
            }
        }
        let search = values
            .remove("search")
            .filter(|value| !value.trim().is_empty());
        let limit = values
            .remove("limit")
            .map(|value| parse_limit(&value))
            .transpose()?
            .unwrap_or(50);
        let after = match values.remove("cursor") {
            Some(value) => match cursor::decode(&value, &scope(search.clone()))? {
                Key::Operator(key) => Some(key),
                _ => return Err(ApiError::ValidationFailed),
            },
            None => None,
        };
        if !values.is_empty() {
            return Err(ApiError::ValidationFailed);
        }
        Ok(Self {
            search,
            after,
            limit,
        })
    }
}

fn no_query(query: &str) -> Result<()> {
    if query.is_empty() {
        Ok(())
    } else {
        Err(ApiError::ValidationFailed)
    }
}

fn id(params: &HashMap<String, String>, key: &str) -> Result<Uuid> {
    params
        .get(key)
        .and_then(|value| value.parse().ok())
        .ok_or(ApiError::ValidationFailed)
}

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod tests;
