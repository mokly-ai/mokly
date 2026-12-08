//! Indexed totals of agent ledger entries in a half-open period.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Timestamptz, Uuid};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_usage::AgentUsageTotals;
use mkc_store_interface::error::{ErrorResultExt, Result};

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = BigInt)]
    seconds: i64,
    #[diesel(sql_type = BigInt)]
    pool_seconds: i64,
    #[diesel(sql_type = BigInt)]
    pool_nanocents: i64,
    #[diesel(sql_type = BigInt)]
    overage_cents: i64,
    #[diesel(sql_type = BigInt)]
    overage_remainder_nanocents: i64,
}

pub(super) fn read(
    connection: &mut PgConnection,
    organization: OrganizationId,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> Result<AgentUsageTotals> {
    let row = diesel::sql_query(include_str!("totals.sql"))
        .bind::<Uuid, _>(organization.0)
        .bind::<Timestamptz, _>(start)
        .bind::<Timestamptz, _>(end)
        .get_result::<Row>(connection)
        .context("sum agent usage during the pool period")?;
    Ok(AgentUsageTotals {
        seconds: row.seconds,
        pool_seconds: row.pool_seconds,
        pool_nanocents: row.pool_nanocents,
        overage_cents: row.overage_cents,
        overage_remainder_nanocents: row.overage_remainder_nanocents,
    })
}
