//! Postgres queries for agent login metadata and sealed credentials.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{
    AgentLogin, AgentLoginKind, AgentLoginOwner, AgentLoginRefusal, AgentLoginWrite, AgentLogins,
    TurnLoginCandidates,
};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_sessions::agent_column;
use crate::queries::PgQueries;

#[derive(Debug, thiserror::Error)]
enum InvalidRecord {
    #[error("[mkc-store-pg/agent_logins] inconsistent login metadata")]
    Metadata,
}

impl AgentLogins for PgQueries<'_> {
    fn agent_login(
        &mut self,
        owner: AgentLoginOwner,
        agent: SessionAgent,
    ) -> Result<Option<AgentLogin>> {
        let (kind, id) = owner.subject();
        agent_logins::table
            .filter(agent_logins::subject_kind.eq(kind))
            .filter(agent_logins::subject_id.eq(id))
            .filter(agent_logins::agent.eq(agent_column(agent)))
            .select((
                agent_logins::id,
                agent_logins::kind,
                agent_logins::refused_at.is_not_null(),
            ))
            .first::<(Uuid, String, bool)>(self.connection)
            .optional()
            .context("read agent login metadata")?
            .map(|(id, kind, refused)| metadata(id, &kind, refused))
            .transpose()
    }

    fn save_agent_login(&mut self, write: &AgentLoginWrite) -> Result<()> {
        self.delete_agent_login(write.owner, write.agent)?;
        let (subject_kind, subject_id) = write.owner.subject();
        diesel::insert_into(agent_logins::table)
            .values((
                agent_logins::id.eq(write.id),
                agent_logins::subject_kind.eq(subject_kind),
                agent_logins::subject_id.eq(subject_id),
                agent_logins::agent.eq(agent_column(write.agent)),
                agent_logins::kind.eq(write.kind.as_str()),
                agent_logins::secret_key_id.eq(&write.secret_key_id),
                agent_logins::secret.eq(&write.secret),
                agent_logins::created_at.eq(write.at),
                agent_logins::updated_at.eq(write.at),
            ))
            .execute(self.connection)
            .context("save sealed agent login")?;
        Ok(())
    }

    fn delete_agent_login(&mut self, owner: AgentLoginOwner, agent: SessionAgent) -> Result<()> {
        let (kind, id) = owner.subject();
        diesel::delete(
            agent_logins::table
                .filter(agent_logins::subject_kind.eq(kind))
                .filter(agent_logins::subject_id.eq(id))
                .filter(agent_logins::agent.eq(agent_column(agent))),
        )
        .execute(self.connection)
        .context("delete agent login")?;
        Ok(())
    }

    fn mark_agent_login_refused(
        &mut self,
        id: Uuid,
        refusal: AgentLoginRefusal,
        at: DateTime<Utc>,
    ) -> Result<()> {
        diesel::update(
            agent_logins::table
                .find(id)
                .filter(agent_logins::refused_at.is_null()),
        )
        .set((
            agent_logins::refused_at.eq(at),
            agent_logins::refusal.eq(refusal.as_str()),
        ))
        .execute(self.connection)
        .context("mark agent login refused")?;
        Ok(())
    }

    fn turn_login_candidates(
        &mut self,
        starter: UserId,
        workspace: OrganizationId,
        agent: SessionAgent,
    ) -> Result<TurnLoginCandidates> {
        let rows = agent_logins::table
            .filter(agent_logins::agent.eq(agent_column(agent)))
            .filter(
                agent_logins::subject_kind
                    .eq("user")
                    .and(agent_logins::subject_id.eq(starter.0))
                    .or(agent_logins::subject_kind
                        .eq("organization")
                        .and(agent_logins::subject_id.eq(workspace.0))),
            )
            .select((
                agent_logins::subject_kind,
                agent_logins::id,
                agent_logins::kind,
                agent_logins::refused_at.is_not_null(),
            ))
            .load::<(String, Uuid, String, bool)>(self.connection)
            .context("read turn login candidates")?;
        let mut candidates = TurnLoginCandidates::default();
        for (owner, id, kind, refused) in rows {
            let login = Some(metadata(id, &kind, refused)?);
            match owner.as_str() {
                "user" => candidates.personal = login,
                "organization" => candidates.workspace = login,
                _ => return Err(Error::internal(InvalidRecord::Metadata)),
            }
        }
        Ok(candidates)
    }
}

fn metadata(id: Uuid, kind: &str, refused: bool) -> Result<AgentLogin> {
    let kind =
        AgentLoginKind::parse(kind).ok_or_else(|| Error::internal(InvalidRecord::Metadata))?;
    Ok(AgentLogin { id, kind, refused })
}
