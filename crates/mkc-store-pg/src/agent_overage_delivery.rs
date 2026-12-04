//! PostgreSQL claim and outcome writes for agent overage reports.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Integer, Nullable, Text, Timestamptz, Uuid as SqlUuid};
use mkc_db::schema::agent_overage::agent_overage_reports;
use mkc_store_interface::agent_overage_delivery::{
    AgentOverageDelivery, ClaimedOverageReport, OverageDeliveryOutcome,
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
    first_attempt_at: DateTime<Utc>,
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
            first_attempt_at: self.first_attempt_at,
            previous_attempts: self.previous_attempts,
        }
    }
}

impl AgentOverageDelivery for PgQueries<'_> {
    fn claim_agent_overage(
        &mut self,
        now: DateTime<Utc>,
        lease: Uuid,
        lease_until: DateTime<Utc>,
        attempt_limit: i32,
    ) -> Result<Option<ClaimedOverageReport>> {
        diesel::sql_query(include_str!("agent_overage_delivery_claim.sql"))
            .bind::<Timestamptz, _>(now)
            .bind::<SqlUuid, _>(lease)
            .bind::<Timestamptz, _>(lease_until)
            .bind::<Integer, _>(attempt_limit)
            .get_result::<ClaimRow>(self.connection)
            .optional()
            .context("claim agent overage report")
            .map(|row| row.map(ClaimRow::dto))
    }

    fn finish_agent_overage(
        &mut self,
        id: Uuid,
        lease: Uuid,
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
            agent_overage_reports::lease.eq(None::<Uuid>),
            agent_overage_reports::lease_until.eq(None::<DateTime<Utc>>),
        ))
        .execute(self.connection)
        .context("finish agent overage report attempt")
        .map(|count| count == 1)
    }
}
