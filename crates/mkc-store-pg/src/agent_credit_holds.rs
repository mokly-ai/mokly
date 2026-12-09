//! Postgres queries for the holds of Mokly credits.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Timestamptz, Uuid as SqlUuid};
use mkc_db::schema::agent_credit_holds::agent_credit_holds;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::agent_credit_holds::{
    AgentCreditHold, AgentCreditHolds, HeldCredits, HeldPool,
};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

/// The sum of the workspace's pool holds that count at a time.
const POOL_HOLDS: &str = "SELECT LEAST(COALESCE(SUM(nanocents), 0), 9223372036854775807)::bigint
    AS nanocents FROM agent_credit_holds
    WHERE organization_id = $1 AND NOT trial AND expires_at > $2";

/// The sum of the payer's trial holds that count at a time.
const TRIAL_HOLDS: &str = "SELECT LEAST(COALESCE(SUM(nanocents), 0), 9223372036854775807)::bigint
    AS nanocents FROM agent_credit_holds
    WHERE payer_user_id = $1 AND trial AND expires_at > $2";

/// One sum of `POOL_HOLDS` or `TRIAL_HOLDS`.
#[derive(QueryableByName)]
struct HeldRow {
    #[diesel(sql_type = BigInt)]
    nanocents: i64,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/agent_credit_holds] a pool hold records no Team period")]
struct MissingPeriod;

/// One row of `agent_credit_holds`.
#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = agent_credit_holds)]
struct HoldRow {
    request_id: Uuid,
    organization_id: Uuid,
    payer_user_id: Uuid,
    turn_id: Uuid,
    trial: bool,
    nanocents: i64,
    created_at: DateTime<Utc>,
    expires_at: DateTime<Utc>,
    period_start: Option<DateTime<Utc>>,
    period_end: Option<DateTime<Utc>>,
    stripe_period: Option<bool>,
    included_nanocents: Option<i64>,
    overage_limit_cents: Option<i64>,
}

impl HoldRow {
    fn record(hold: &AgentCreditHold) -> Self {
        let pool = match hold.credits {
            HeldCredits::Trial => None,
            HeldCredits::Pool(pool) => Some(pool),
        };
        Self {
            request_id: hold.request_id,
            organization_id: hold.organization.0,
            payer_user_id: hold.payer.0,
            turn_id: hold.turn_id,
            trial: pool.is_none(),
            nanocents: hold.nanocents,
            created_at: hold.created_at,
            expires_at: hold.expires_at,
            period_start: pool.map(|pool| pool.period_start),
            period_end: pool.map(|pool| pool.period_end),
            stripe_period: pool.map(|pool| pool.stripe_period),
            included_nanocents: pool.map(|pool| pool.included_nanocents),
            overage_limit_cents: pool.map(|pool| pool.overage_limit_cents),
        }
    }

    fn dto(self) -> Result<AgentCreditHold> {
        let credits = if self.trial {
            HeldCredits::Trial
        } else {
            HeldCredits::Pool(self.pool().ok_or_else(|| Error::internal(MissingPeriod))?)
        };
        Ok(AgentCreditHold {
            request_id: self.request_id,
            organization: OrganizationId(self.organization_id),
            payer: UserId(self.payer_user_id),
            turn_id: self.turn_id,
            credits,
            nanocents: self.nanocents,
            created_at: self.created_at,
            expires_at: self.expires_at,
        })
    }

    /// The Team period of a pool hold, which the table's check sets on each
    /// pool hold.
    fn pool(&self) -> Option<HeldPool> {
        Some(HeldPool {
            period_start: self.period_start?,
            period_end: self.period_end?,
            stripe_period: self.stripe_period?,
            included_nanocents: self.included_nanocents?,
            overage_limit_cents: self.overage_limit_cents?,
        })
    }
}

impl AgentCreditHolds for PgQueries<'_> {
    fn insert_agent_credit_hold(&mut self, hold: &AgentCreditHold) -> Result<()> {
        diesel::insert_into(agent_credit_holds::table)
            .values(HoldRow::record(hold))
            .execute(self.connection)
            .context("insert agent credit hold")?;
        Ok(())
    }

    fn agent_pool_holds(&mut self, organization: OrganizationId, at: DateTime<Utc>) -> Result<i64> {
        diesel::sql_query(POOL_HOLDS)
            .bind::<SqlUuid, _>(organization.0)
            .bind::<Timestamptz, _>(at)
            .get_result::<HeldRow>(self.connection)
            .context("sum agent pool holds")
            .map(|row| row.nanocents)
    }

    fn agent_trial_holds(&mut self, payer: UserId, at: DateTime<Utc>) -> Result<i64> {
        diesel::sql_query(TRIAL_HOLDS)
            .bind::<SqlUuid, _>(payer.0)
            .bind::<Timestamptz, _>(at)
            .get_result::<HeldRow>(self.connection)
            .context("sum agent trial holds")
            .map(|row| row.nanocents)
    }

    fn agent_credit_hold(&mut self, request_id: Uuid) -> Result<Option<AgentCreditHold>> {
        agent_credit_holds::table
            .find(request_id)
            .select(HoldRow::as_select())
            .first(self.connection)
            .optional()
            .context("read agent credit hold")?
            .map(HoldRow::dto)
            .transpose()
    }

    fn delete_agent_credit_hold(&mut self, request_id: Uuid) -> Result<()> {
        diesel::delete(agent_credit_holds::table.find(request_id))
            .execute(self.connection)
            .context("delete agent credit hold")?;
        Ok(())
    }

    fn prune_agent_credit_holds(
        &mut self,
        organization: OrganizationId,
        payer: UserId,
        expired_before: DateTime<Utc>,
    ) -> Result<()> {
        diesel::delete(
            agent_credit_holds::table
                .filter(
                    agent_credit_holds::organization_id
                        .eq(organization.0)
                        .or(agent_credit_holds::payer_user_id.eq(payer.0)),
                )
                .filter(agent_credit_holds::expires_at.lt(expired_before)),
        )
        .execute(self.connection)
        .context("prune expired agent credit holds")?;
        Ok(())
    }
}
