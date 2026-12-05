//! PostgreSQL claim and outcome writes for agent overage reports.

use chrono::{DateTime, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Bool, Integer, Nullable, Text, Timestamptz, Uuid as SqlUuid};
use mkc_db::schema::agent_overage::agent_overage_reports;
use mkc_db::schema::platform::organizations;
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_overage_delivery::{
    AgentOverageDelivery, ClaimedOverageReport, ClosingOverageQueue, OverageDeliveryOutcome,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(QueryableByName)]
struct ClaimRow {
    #[diesel(sql_type = SqlUuid)]
    id: Uuid,
    #[diesel(sql_type = Nullable<Text>)]
    customer_id: Option<String>,
    #[diesel(sql_type = BigInt)]
    cents: i64,
    #[diesel(sql_type = Timestamptz)]
    occurred_at: DateTime<Utc>,
    #[diesel(sql_type = Timestamptz)]
    period_end: DateTime<Utc>,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    first_unknown_at: Option<DateTime<Utc>>,
    #[diesel(sql_type = Timestamptz)]
    attempt_started_at: DateTime<Utc>,
    #[diesel(sql_type = Integer)]
    previous_attempts: i32,
}

impl ClaimRow {
    fn dto(self) -> ClaimedOverageReport {
        ClaimedOverageReport {
            id: self.id,
            customer_id: self.customer_id,
            cents: self.cents,
            occurred_at: self.occurred_at,
            period_end: self.period_end,
            first_unknown_at: self.first_unknown_at,
            attempt_started_at: self.attempt_started_at,
            previous_attempts: self.previous_attempts,
        }
    }
}

#[derive(QueryableByName)]
struct QueueRow {
    #[diesel(sql_type = BigInt)]
    unsent: i64,
    #[diesel(sql_type = Bool)]
    has_active_attempt: bool,
    #[diesel(sql_type = Bool)]
    has_due_report: bool,
}

impl AgentOverageDelivery for PgQueries<'_> {
    fn claim_agent_overage(
        &mut self,
        now: DateTime<Utc>,
        lease: Uuid,
        lease_until: DateTime<Utc>,
        closing_workspace: Option<OrganizationId>,
    ) -> Result<Option<ClaimedOverageReport>> {
        diesel::sql_query(include_str!("agent_overage_delivery_claim.sql"))
            .bind::<Timestamptz, _>(now)
            .bind::<SqlUuid, _>(lease)
            .bind::<Timestamptz, _>(lease_until)
            .bind::<Nullable<SqlUuid>, _>(closing_workspace.map(|organization| organization.0))
            .get_result::<ClaimRow>(self.connection)
            .optional()
            .context("claim agent overage report")
            .map(|row| row.map(ClaimRow::dto))
    }

    fn finish_agent_overage(
        &mut self,
        id: Uuid,
        lease: Uuid,
        outcome_unknown: bool,
        outcome: &OverageDeliveryOutcome,
    ) -> Result<bool> {
        let (due_at, sent_at, failed_at, last_failure) = match outcome {
            OverageDeliveryOutcome::Sent(at) => (*at, Some(*at), None, None),
            OverageDeliveryOutcome::Retry(at, failure) => (*at, None, None, Some(failure.as_str())),
            OverageDeliveryOutcome::Failed(at, failure) => {
                (*at, None, Some(*at), Some(failure.as_str()))
            }
        };
        diesel::update(
            agent_overage_reports::table
                .find(id)
                .filter(agent_overage_reports::lease.eq(lease)),
        )
        .set((
            agent_overage_reports::due_at.eq(due_at),
            agent_overage_reports::sent_at.eq(sent_at),
            agent_overage_reports::failed_at.eq(failed_at),
            agent_overage_reports::last_failure.eq(last_failure),
            agent_overage_reports::first_unknown_at.eq(sql::<Nullable<Timestamptz>>(
                "CASE WHEN ",
            )
            .bind::<Bool, _>(outcome_unknown)
            .sql(" THEN COALESCE(first_unknown_at, attempt_started_at) ELSE first_unknown_at END")),
            agent_overage_reports::attempt_started_at.eq(None::<DateTime<Utc>>),
            agent_overage_reports::lease.eq(None::<Uuid>),
            agent_overage_reports::lease_until.eq(None::<DateTime<Utc>>),
        ))
        .execute(self.connection)
        .context("finish agent overage report attempt")
        .map(|count| count == 1)
    }

    fn stop_agent_overage(
        &mut self,
        organization: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<()> {
        diesel::update(
            organizations::table
                .find(organization.0)
                .filter(organizations::agent_overage_stopped_at.is_null()),
        )
        .set(organizations::agent_overage_stopped_at.eq(now))
        .execute(self.connection)
        .context("stop new agent overage")?;
        Ok(())
    }

    fn closing_overage_queue(
        &mut self,
        organization: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<ClosingOverageQueue> {
        let row = diesel::sql_query(
            "SELECT count(*) AS unsent,
             COALESCE(bool_or(r.lease_until > $2), false) AS has_active_attempt,
             COALESCE(bool_or(r.failed_at IS NULL AND r.due_at <= o.agent_overage_stopped_at), false)
                AS has_due_report
             FROM agent_overage_reports r
             JOIN organizations o ON o.id = r.organization_id
             WHERE r.organization_id = $1 AND r.sent_at IS NULL",
        )
        .bind::<SqlUuid, _>(organization.0)
        .bind::<Timestamptz, _>(now)
        .get_result::<QueueRow>(self.connection)
        .context("read pending overage before final invoice")?;
        Ok(ClosingOverageQueue {
            unsent: row.unsent,
            has_active_attempt: row.has_active_attempt,
            has_due_report: row.has_due_report,
        })
    }

    fn requeue_agent_overage(
        &mut self,
        now: DateTime<Utc>,
        earliest_event: DateTime<Utc>,
        unknown_after: DateTime<Utc>,
        period_end_after: DateTime<Utc>,
    ) -> Result<usize> {
        diesel::sql_query(include_str!("agent_overage_requeue.sql"))
            .bind::<Timestamptz, _>(now)
            .bind::<Timestamptz, _>(earliest_event)
            .bind::<Timestamptz, _>(unknown_after)
            .bind::<Timestamptz, _>(period_end_after)
            .execute(self.connection)
            .context("requeue safe stopped overage reports")
    }
}
