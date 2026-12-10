//! Postgres queries for durable model-gateway turn tokens.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Bool, Text};
use mkc_db::schema::agent_turns::agent_turns;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::agent_receipt_projection::RunnerReceiptJson;
use mkc_store_interface::agent_turns::{
    AgentTurnEndReceipt, AgentTurnLocation, AgentTurnPayer, AgentTurns, EndedAgentTurn,
    NewAgentTurn, RunningAgentTurn, TurnStopCause,
};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_turn_deadlines;
use crate::queries::PgQueries;

/// The payer of a turn, read across the schema modules of sessions and projects.
const READ_PAYER: &str = "SELECT p.organization_id, s.starter_id FROM agent_turns t
    JOIN agent_sessions s ON s.id = t.session_id
    JOIN projects p ON p.id = s.project_id
    WHERE t.id = $1";

/// One row of `READ_PAYER`.
#[derive(QueryableByName)]
struct PayerRow {
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    starter_id: Uuid,
}

#[derive(QueryableByName)]
struct EndReceiptRow {
    #[diesel(sql_type = Text)]
    receipt: String,
    #[diesel(sql_type = sql_types::Uuid)]
    sandbox_id: Uuid,
    #[diesel(sql_type = Bool)]
    sandbox_ended: bool,
}

#[derive(Queryable, QueryableByName, Selectable)]
#[diesel(table_name = agent_turns)]
pub(super) struct RunningRow {
    id: Uuid,
    session_id: Uuid,
    sandbox_id: Uuid,
    stop_cause: Option<String>,
}

impl RunningRow {
    pub(super) fn dto(self) -> Result<RunningAgentTurn> {
        Ok(RunningAgentTurn {
            id: self.id,
            session_id: self.session_id,
            sandbox_id: self.sandbox_id,
            stop_cause: self.stop_cause.as_deref().map(stop_cause).transpose()?,
        })
    }
}

#[derive(QueryableByName)]
struct AwaitsEnd {
    #[diesel(sql_type = Bool)]
    present: bool,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/agent_turns] invalid stored stop cause")]
struct InvalidStopCause;

fn stop_cause(value: &str) -> Result<TurnStopCause> {
    match value {
        "member" => Ok(TurnStopCause::Member),
        "time-limit" => Ok(TurnStopCause::TimeLimit),
        "minutes" => Ok(TurnStopCause::Minutes),
        "credits" => Ok(TurnStopCause::Credits),
        _ => Err(Error::internal(InvalidStopCause)),
    }
}

fn cause_column(cause: TurnStopCause) -> &'static str {
    match cause {
        TurnStopCause::Member => "member",
        TurnStopCause::TimeLimit => "time-limit",
        TurnStopCause::Minutes => "minutes",
        TurnStopCause::Credits => "credits",
    }
}

impl AgentTurns for PgQueries<'_> {
    fn insert_agent_turn(&mut self, turn: &NewAgentTurn) -> Result<()> {
        diesel::insert_into(agent_turns::table)
            .values((
                agent_turns::id.eq(turn.id),
                agent_turns::session_id.eq(turn.session_id),
                agent_turns::sandbox_id.eq(turn.sandbox_id),
                agent_turns::model.eq(turn.model.as_str()),
                agent_turns::effort.eq(turn.effort.as_str()),
                agent_turns::stop_cause.eq(turn.stop_cause.map(cause_column)),
                agent_turns::login_id.eq(&turn.login_id),
                agent_turns::token_digest.eq(&turn.token_digest),
                agent_turns::started_at.eq(turn.started_at),
                agent_turns::expires_at.eq(turn.expires_at),
                agent_turns::github_grant_id.eq(turn.github_grant_id),
            ))
            .execute(self.connection)
            .context("insert agent turn")?;
        Ok(())
    }

    fn agent_turn_permits(&mut self, id: Uuid, token_digest: &str) -> Result<bool> {
        agent_turns::table
            .filter(agent_turns::id.eq(id))
            .filter(agent_turns::token_digest.eq(token_digest))
            .filter(agent_turns::revoked_at.is_null())
            .filter(agent_turns::ended_at.is_null())
            .select(agent_turns::id)
            .first::<Uuid>(self.connection)
            .optional()
            .context("check agent turn permit")
            .map(|row| row.is_some())
    }

    fn agent_turn_payer(&mut self, id: Uuid) -> Result<Option<AgentTurnPayer>> {
        let row = diesel::sql_query(READ_PAYER)
            .bind::<sql_types::Uuid, _>(id)
            .get_result::<PayerRow>(self.connection)
            .optional()
            .context("read agent turn payer")?;
        Ok(row.map(|row| AgentTurnPayer {
            workspace: OrganizationId(row.organization_id),
            starter: UserId(row.starter_id),
        }))
    }

    fn revoke_agent_turn(&mut self, id: Uuid, token_digest: &str, at: DateTime<Utc>) -> Result<()> {
        diesel::update(
            agent_turns::table
                .filter(agent_turns::id.eq(id))
                .filter(agent_turns::token_digest.eq(token_digest))
                .filter(agent_turns::revoked_at.is_null()),
        )
        .set(agent_turns::revoked_at.eq(at))
        .execute(self.connection)
        .context("revoke agent turn")?;
        Ok(())
    }

    fn running_agent_turn(
        &mut self,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Option<RunningAgentTurn>> {
        agent_turns::table
            .filter(agent_turns::session_id.eq(session))
            .filter(agent_turns::ended_at.is_null())
            .filter(agent_turns::expires_at.gt(at))
            .order((agent_turns::started_at.desc(), agent_turns::id.desc()))
            .select(RunningRow::as_select())
            .first(self.connection)
            .optional()
            .context("read running agent turn")?
            .map(RunningRow::dto)
            .transpose()
    }

    fn lock_running_agent_turn(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Option<RunningAgentTurn>> {
        agent_turns::table
            .find(id)
            .filter(agent_turns::ended_at.is_null())
            .filter(agent_turns::expires_at.gt(at))
            .select(RunningRow::as_select())
            .for_update()
            .first(self.connection)
            .optional()
            .context("lock running agent turn")?
            .map(RunningRow::dto)
            .transpose()
    }

    fn unended_agent_turn(&mut self, id: Uuid) -> Result<Option<AgentTurnLocation>> {
        agent_turn_deadlines::locate(self.connection, id)
    }

    fn agent_turns_due(
        &mut self,
        started_by: DateTime<Utc>,
        at: DateTime<Utc>,
    ) -> Result<Vec<AgentTurnLocation>> {
        agent_turn_deadlines::due(self.connection, started_by, at)
    }

    fn unended_agent_sandbox_turns(&mut self, sandboxes: &[Uuid]) -> Result<Vec<RunningAgentTurn>> {
        agent_turns::table
            .filter(agent_turns::sandbox_id.eq_any(sandboxes))
            .filter(agent_turns::ended_at.is_null())
            .order(agent_turns::id)
            .select(RunningRow::as_select())
            .load::<RunningRow>(self.connection)
            .context("read unended turns of sandbox records")?
            .into_iter()
            .map(RunningRow::dto)
            .collect()
    }

    fn agent_session_turn_awaits_end(&mut self, session: Uuid) -> Result<bool> {
        let row = diesel::sql_query(
            "SELECT EXISTS(
                SELECT 1 FROM agent_turns t
                JOIN agent_runner_commands c ON c.sandbox_id = t.sandbox_id AND c.turn_id = t.id::text
                WHERE t.session_id = $1 AND c.command_id = 'turn-' || t.id::text
            ) AS present",
        )
        .bind::<sql_types::Uuid, _>(session)
        .get_result::<AwaitsEnd>(self.connection)
        .context("check for commands of an earlier agent turn")?;
        Ok(row.present)
    }

    fn set_agent_turn_stop_cause(&mut self, id: Uuid, cause: TurnStopCause) -> Result<bool> {
        let changed = diesel::update(
            agent_turns::table
                .find(id)
                .filter(agent_turns::ended_at.is_null())
                .filter(agent_turns::stop_cause.is_null()),
        )
        .set(agent_turns::stop_cause.eq(cause_column(cause)))
        .execute(self.connection)
        .context("record agent turn stop cause")?;
        Ok(changed == 1)
    }

    fn end_agent_turn(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<Option<EndedAgentTurn>> {
        let row = diesel::update(
            agent_turns::table
                .find(id)
                .filter(agent_turns::ended_at.is_null()),
        )
        .set(agent_turns::ended_at.eq(at))
        .returning((
            agent_turns::session_id,
            agent_turns::started_at,
            agent_turns::stop_cause,
        ))
        .get_result::<(Uuid, DateTime<Utc>, Option<String>)>(self.connection)
        .optional()
        .context("end agent turn")?;
        row.map(|(session_id, started_at, cause)| {
            Ok(EndedAgentTurn {
                session_id,
                started_at,
                stop_cause: cause.as_deref().map(stop_cause).transpose()?,
            })
        })
        .transpose()
    }

    fn record_agent_turn_end_receipt(
        &mut self,
        turn: Uuid,
        runner: &[u8],
        receipt_id: i64,
    ) -> Result<()> {
        diesel::update(agent_turns::table.find(turn))
            .set((
                agent_turns::end_runner_id.eq(runner),
                agent_turns::end_receipt_id.eq(receipt_id),
            ))
            .execute(self.connection)
            .context("record published agent turn end receipt")?;
        Ok(())
    }

    fn agent_turn_end_receipt(
        &mut self,
        session: Uuid,
        turn: Uuid,
    ) -> Result<Option<AgentTurnEndReceipt>> {
        let row = diesel::sql_query(include_str!("agent_turn_end_receipt.sql"))
            .bind::<sql_types::Uuid, _>(turn)
            .bind::<sql_types::Uuid, _>(session)
            .get_result::<EndReceiptRow>(self.connection)
            .optional()
            .context("read agent turn end receipt")?;
        Ok(row.map(|row| AgentTurnEndReceipt {
            receipt: RunnerReceiptJson(row.receipt),
            sandbox_id: row.sandbox_id,
            sandbox_ended: row.sandbox_ended,
        }))
    }
}
