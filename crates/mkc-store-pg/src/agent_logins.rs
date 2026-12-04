//! Postgres queries for agent login metadata and sealed credentials.

use diesel::prelude::*;
use diesel::query_dsl::methods;
use diesel::result;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{
    AgentLogin, AgentLoginKind, AgentLoginOwner, AgentLoginWrite, AgentLogins, TurnLoginCandidates,
};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_sessions::agent_column;
use crate::queries::PgQueries;

#[derive(Debug, thiserror::Error)]
enum InvalidRecord {
    #[error("[mkc-store-pg/agent_logins] inconsistent login metadata")]
    Metadata,
    #[error("[mkc-store-pg/agent_logins] sealed login ID differs from stored login ID")]
    ReplacementId,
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
            .select((agent_logins::id, agent_logins::kind))
            .first::<(Uuid, String)>(self.connection)
            .optional()
            .context("read agent login metadata")?
            .map(|(id, kind)| metadata(id, &kind))
            .transpose()
    }

    fn lock_agent_login_id(
        &mut self,
        owner: AgentLoginOwner,
        agent: SessionAgent,
    ) -> Result<Option<Uuid>> {
        let (kind, id) = owner.subject();
        agent_logins::table
            .filter(agent_logins::subject_kind.eq(kind))
            .filter(agent_logins::subject_id.eq(id))
            .filter(agent_logins::agent.eq(agent_column(agent)))
            .select(agent_logins::id)
            .for_update()
            .first::<Uuid>(self.connection)
            .optional()
            .context("lock agent login ID")
    }

    fn save_agent_login(&mut self, write: &AgentLoginWrite) -> Result<()> {
        let (subject_kind, subject_id) = write.owner.subject();
        let replacement = (
            agent_logins::kind.eq(write.kind.as_str()),
            agent_logins::secret_key_id.eq(&write.secret_key_id),
            agent_logins::secret.eq(&write.secret),
            agent_logins::updated_at.eq(write.at),
        );
        let update = diesel::insert_into(agent_logins::table)
            .values((
                agent_logins::id.eq(write.id),
                agent_logins::subject_kind.eq(subject_kind),
                agent_logins::subject_id.eq(subject_id),
                agent_logins::agent.eq(agent_column(write.agent)),
                agent_logins::created_at.eq(write.at),
                replacement,
            ))
            .on_conflict((
                agent_logins::subject_kind,
                agent_logins::subject_id,
                agent_logins::agent,
            ))
            .do_update()
            .set(replacement);
        let changed = match methods::FilterDsl::filter(update, agent_logins::id.eq(write.id))
            .execute(self.connection)
        {
            Err(result::Error::DatabaseError(kind, _)) => {
                let safe = result::Error::DatabaseError(
                    kind,
                    Box::new("agent login write failed".to_owned()),
                );
                return Err(Error::internal(safe));
            }
            result => result.context("save sealed agent login")?,
        };
        if changed != 1 {
            return Err(Error::internal(InvalidRecord::ReplacementId));
        }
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
            ))
            .load::<(String, Uuid, String)>(self.connection)
            .context("read turn login candidates")?;
        let mut candidates = TurnLoginCandidates::default();
        for (owner, id, kind) in rows {
            let login = Some(metadata(id, &kind)?);
            match owner.as_str() {
                "user" => candidates.personal = login,
                "organization" => candidates.workspace = login,
                _ => return Err(Error::internal(InvalidRecord::Metadata)),
            }
        }
        Ok(candidates)
    }
}

fn metadata(id: Uuid, kind: &str) -> Result<AgentLogin> {
    let kind =
        AgentLoginKind::parse(kind).ok_or_else(|| Error::internal(InvalidRecord::Metadata))?;
    Ok(AgentLogin { id, kind })
}
