//! Session API actions with shared project membership checks.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::Role;
use mkc_store_interface::agent_sessions::SessionActor;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Queries, Store};

use crate::error::{ApiError, Result};
use crate::payload::Reply;
use crate::platform::project_access::{ProjectAccess, ProjectReader};

use super::input::Action;

#[unimock::unimock(api = [ExecuteAgentSessionsMock])]
pub(crate) trait AgentSessionsApi: Send + Sync {
    fn execute(&self, actor: SessionActor, project: ProjectId, action: Action) -> Result<Reply>;
}

pub(crate) struct AgentSessionsService {
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<dyn Runtime>,
}

impl AgentSessionsApi for AgentSessionsService {
    fn execute(&self, actor: SessionActor, project: ProjectId, action: Action) -> Result<Reply> {
        match action {
            Action::Start(input) => self.start(actor, project, input),
            Action::List(query) => self.list(actor.id, project, query),
            Action::Get(id) => self.get(actor.id, project, id),
            Action::Events(id, query) => self.events(actor.id, project, id, query),
            Action::Send(id, input) => self.send(actor, project, id, input),
            Action::Stop(id) => self.stop(actor, project, id),
            Action::End(id) => self.end(actor, project, id),
        }
    }
}

pub(super) fn member_access(
    queries: &mut dyn Queries,
    project: ProjectId,
    actor: UserId,
) -> Result<(Project, Role)> {
    let access: &dyn ProjectAccess = &ProjectReader { actor: Some(actor) };
    let (project, role) = access.read(queries, project)?;
    Ok((project, role.ok_or(ApiError::NotFound)?))
}
