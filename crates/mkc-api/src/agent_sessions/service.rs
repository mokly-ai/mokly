//! Session API actions with shared project membership checks.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::{Role, SessionEndCause};
use mkc_store_interface::agent_sessions::{SessionActor, SessionEnd, SessionEventKind};
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Queries, Store};

use crate::api_transaction;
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

pub(super) struct ProjectMember {
    project: Project,
    role: Role,
}

impl ProjectMember {
    pub(super) fn project(&self) -> &Project {
        &self.project
    }

    pub(super) fn role(&self) -> Role {
        self.role
    }
}

impl AgentSessionsApi for AgentSessionsService {
    fn execute(&self, actor: SessionActor, project: ProjectId, action: Action) -> Result<Reply> {
        let user = actor.id;
        let run =
            |read_only,
             context,
             apply: &mut dyn FnMut(&mut dyn Queries, &ProjectMember) -> Result<Reply>| {
                api_transaction::run(self.store.as_ref(), read_only, context, |queries| {
                    let member = member_access(queries, project, user)?;
                    apply(queries, &member)
                })
            };

        match action {
            Action::Start(input) => {
                let id = self.runtime.id();
                let at = self.runtime.now();
                run(false, "start agent session", &mut |queries, member| {
                    member.start(queries, &actor, &input, id, at)
                })
            }
            Action::List(query) => run(true, "read branch sessions", &mut |queries, member| {
                member.list(queries, &query)
            }),
            Action::Get(id) => run(true, "read agent session", &mut |queries, member| {
                member.get(queries, id)
            }),
            Action::Events(id, query) => {
                run(true, "read agent session events", &mut |queries, member| {
                    member.events(queries, id, &query)
                })
            }
            Action::Send(id, input) => {
                let at = self.runtime.now();
                let kind = SessionEventKind::Message {
                    actor,
                    message_id: self.runtime.id(),
                    body: input.body,
                };
                run(
                    false,
                    "send agent session message",
                    &mut |queries, member| member.send(queries, user, id, at, &kind),
                )
            }
            Action::Stop(id) => {
                let at = self.runtime.now();
                let kind = SessionEventKind::Stop { actor };
                run(false, "stop agent session turn", &mut |queries, member| {
                    member.stop(queries, user, id, at, &kind)
                })
            }
            Action::End(id) => {
                let end = SessionEnd {
                    at: self.runtime.now(),
                    cause: SessionEndCause::Member,
                    actor: Some(actor),
                };
                run(false, "end agent session", &mut |queries, member| {
                    member.end(queries, user, id, &end)
                })
            }
        }
    }
}

fn member_access(
    queries: &mut dyn Queries,
    project: ProjectId,
    actor: UserId,
) -> Result<ProjectMember> {
    let access: &dyn ProjectAccess = &ProjectReader { actor: Some(actor) };
    let (project, role) = access.read(queries, project)?;
    Ok(ProjectMember {
        project,
        role: role.ok_or(ApiError::NotFound)?,
    })
}
