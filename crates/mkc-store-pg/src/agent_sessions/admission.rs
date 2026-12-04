//! Workspace plan read under the start transaction's workspace lock.

use diesel::prelude::*;
use mkc_db::schema::platform::organizations;
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::Plan;
use mkc_store_interface::error::{ErrorResultExt, Result};

use crate::queries::PgQueries;

pub(super) fn lock_plan(
    queries: &mut PgQueries<'_>,
    workspace: OrganizationId,
) -> Result<Option<Plan>> {
    organizations::table
        .find(workspace.0)
        .select(organizations::plan)
        .for_update()
        .first::<String>(queries.connection)
        .optional()
        .context("lock workspace and read its session plan")?
        .map(|plan| plan.parse().context("decode workspace session plan"))
        .transpose()
}
