//! Store for one-use screen grants.

use chrono::{DateTime, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::{Nullable, Uuid as SqlUuid};
use mkc_db::schema::agent_sessions::agent_branches;
use mkc_db::schema::screen_grants::screen_grants;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::screen_grants::{ScreenGrant, ScreenGrants};
use uuid::Uuid;

use crate::queries::PgQueries;

impl ScreenGrants for PgQueries<'_> {
    fn screen_branch_project(&mut self, branch: Uuid) -> Result<Option<ProjectId>> {
        let project = agent_branches::table
            .find(branch)
            .select(agent_branches::project_id)
            .first::<Uuid>(self.connection)
            .optional()
            .context("read screen grant branch project")?;
        Ok(project.map(ProjectId))
    }

    fn insert_screen_grant(&mut self, grant: &ScreenGrant) -> Result<()> {
        diesel::insert_into(screen_grants::table)
            .values((
                screen_grants::digest.eq(&grant.digest),
                screen_grants::agent_branch_id.eq(grant.branch_id),
                screen_grants::user_id.eq(grant.user_id.0),
                screen_grants::expires_at.eq(grant.expires_at),
            ))
            .execute(self.connection)
            .context("insert screen grant")?;
        Ok(())
    }

    fn consume_screen_grant(&mut self, digest: &str, branch: Uuid) -> Result<Option<UserId>> {
        // RETURNING reads the live clock after DELETE acquires the row lock.
        let user = diesel::delete(
            screen_grants::table
                .find(digest)
                .filter(screen_grants::agent_branch_id.eq(branch)),
        )
        .returning(sql::<Nullable<SqlUuid>>(
            "CASE WHEN expires_at > clock_timestamp() THEN user_id END",
        ))
        .get_result::<Option<Uuid>>(self.connection)
        .optional()
        .context("consume screen grant once")?;
        Ok(user.flatten().map(UserId))
    }

    fn prune_screen_grants(&mut self, now: DateTime<Utc>) -> Result<()> {
        diesel::delete(screen_grants::table.filter(screen_grants::expires_at.le(now)))
            .execute(self.connection)
            .context("delete expired screen grants")?;
        Ok(())
    }
}
