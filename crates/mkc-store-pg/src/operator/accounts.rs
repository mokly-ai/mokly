//! The workspaces and the direct project grants of one account.
//!
//! Only accepted memberships name a user, so a pending invitation is not a workspace of
//! the account. Both statements read through the user indexes of their first table.

use diesel::prelude::*;
use diesel::sql_types::Text;
use mkc_domain::ids::UserId;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::operator::{UserGrant, UserWorkspace};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::summary;

#[derive(QueryableByName)]
struct MembershipRow {
    #[diesel(embed)]
    workspace: summary::Row,
    #[diesel(sql_type = Text)]
    role: String,
}

#[derive(QueryableByName)]
struct GrantRow {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    grant_id: Uuid,
    #[diesel(sql_type = Text)]
    role: String,
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = Text)]
    project_name: String,
    #[diesel(embed)]
    workspace: summary::Row,
}

impl PgQueries<'_> {
    /// The accepted memberships of an account, with each workspace and role.
    pub(super) fn user_workspaces(&mut self, user: UserId) -> Result<Vec<UserWorkspace>> {
        let rows: Vec<MembershipRow> = diesel::sql_query(include_str!("user_workspaces.sql"))
            .bind::<diesel::sql_types::Uuid, _>(user.0)
            .load(self.connection)
            .context("read operator user workspaces")?;
        rows.into_iter()
            .map(|row| {
                Ok(UserWorkspace {
                    workspace: row.workspace.dto()?,
                    role: row
                        .role
                        .parse()
                        .context("decode operator membership role")?,
                })
            })
            .collect()
    }

    /// The direct project grants of an account, with each project's workspace.
    pub(super) fn user_grants(&mut self, user: UserId) -> Result<Vec<UserGrant>> {
        let rows: Vec<GrantRow> = diesel::sql_query(include_str!("user_grants.sql"))
            .bind::<diesel::sql_types::Uuid, _>(user.0)
            .load(self.connection)
            .context("read operator user grants")?;
        rows.into_iter()
            .map(|row| {
                Ok(UserGrant {
                    id: row.grant_id.into(),
                    project: row.project_id.into(),
                    project_name: row.project_name,
                    workspace: row.workspace.dto()?,
                    role: row.role.parse().context("decode operator grant role")?,
                })
            })
            .collect()
    }
}
