//! Session API actions with shared project membership checks.

use std::sync::Arc;

use chrono::TimeDelta;
use mkc_auth::runtime::{Runtime, hash};
use mkc_billing::entitlements::Entitlements;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::Role;
use mkc_publications::locations::Locations;
use mkc_store_interface::agent_session_messages::SessionMessage;
use mkc_store_interface::agent_sessions::SessionActor;
use mkc_store_interface::project::Project;
use mkc_store_interface::screen_grants::ScreenGrant;
use mkc_store_interface::store::{Queries, Store};
use tokio::sync::Notify;

use crate::agent_turns::service::AgentTurnService;
use crate::api_transaction;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};
use crate::platform::project_access::{ProjectAccess, ProjectReader};

use super::input::Action;
use super::screen_grant::ScreenGrantView;
use super::starts::SessionCreation;
use super::writes::Submission;

#[unimock::unimock(api = [ExecuteAgentSessionsMock])]
pub(crate) trait AgentSessionsApi: Send + Sync {
    fn execute(&self, actor: SessionActor, project: ProjectId, action: Action) -> Result<Reply>;
}

pub(crate) struct AgentSessionsService {
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<dyn Runtime>,
    pub(crate) entitlements: Arc<dyn Entitlements>,
    pub(crate) locations: Locations,
    /// Turn operations when the gateway and command queue are configured.
    pub(crate) turns: Option<Arc<dyn AgentTurnService>>,
    /// Wakes the title worker of this replica after a start commits its first message.
    pub(crate) title_wake: Arc<Notify>,
}

pub(super) struct ProjectMember<'a> {
    pub(super) project: Project,
    pub(super) role: Role,
    pub(super) entitlements: &'a dyn Entitlements,
    pub(super) runtime: &'a dyn Runtime,
    pub(super) turns: Option<&'a dyn AgentTurnService>,
}

impl ProjectMember<'_> {
    pub(super) fn project(&self) -> &Project {
        &self.project
    }

    pub(super) fn turns(&self) -> Result<&dyn AgentTurnService> {
        self.turns.ok_or(ApiError::OperationUnavailable)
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
             apply: &mut dyn FnMut(&mut dyn Queries, &ProjectMember<'_>) -> Result<Reply>| {
                api_transaction::run(self.store.as_ref(), read_only, context, |queries| {
                    let member = self.member_access(queries, project, user)?;
                    apply(queries, &member)
                })
            };

        match action {
            Action::IssueScreenGrant(branch) => {
                let secret = self.runtime.secret().context("generate screen grant")?;
                let record = ScreenGrant {
                    digest: hash(&secret),
                    branch_id: branch,
                    user_id: user,
                    expires_at: self.runtime.now() + TimeDelta::seconds(60),
                };
                run(false, "issue screen grant", &mut |queries, member| {
                    member.insert_screen_grant(queries, &record)?;
                    Ok(Reply::created(Payload::ScreenGrant(ScreenGrantView::new(
                        secret.clone(),
                        self.locations.session(branch),
                    ))))
                })
            }
            Action::CreateBranch(input) => {
                let branch = self.runtime.id();
                let creation = SessionCreation::new(self.runtime.as_ref());
                let reply = run(false, "create agent branch", &mut |queries, member| {
                    member.create_branch(queries, &actor, &input, branch, &creation)
                })?;
                self.title_wake.notify_one();
                Ok(reply)
            }
            Action::CreateSession(branch, input) => {
                let creation = SessionCreation::new(self.runtime.as_ref());
                let reply = run(
                    false,
                    "create agent branch session",
                    &mut |queries, member| {
                        member.create_session(queries, &actor, branch, &input, &creation)
                    },
                )?;
                self.title_wake.notify_one();
                Ok(reply)
            }
            Action::SuggestName => {
                run(true, "suggest agent branch name", &mut |queries, member| {
                    member.suggest_name(queries, user, self.runtime.as_ref())
                })
            }
            Action::GetBranch(id) => run(true, "read agent branch", &mut |queries, member| {
                member.get_branch(queries, id)
            }),
            Action::ListBranches(query) => run(
                true,
                "read project agent branches",
                &mut |queries, member| member.list_branches(queries, &query),
            ),
            Action::List(query) => run(true, "read branch sessions", &mut |queries, member| {
                member.list(queries, user, &query)
            }),
            Action::Get(id) => run(true, "read agent session", &mut |queries, member| {
                member.get(queries, user, id)
            }),
            Action::Events(id, query) => {
                run(true, "read agent session events", &mut |queries, member| {
                    member.events(queries, id, &query)
                })
            }
            Action::Send(id, input) => {
                let at = self.runtime.now();
                let submission = Submission {
                    actor,
                    message: SessionMessage {
                        id: self.runtime.id(),
                        body: input.body,
                        model: input.model,
                        effort: input.effort,
                    },
                    at,
                };
                run(
                    false,
                    "send agent session message",
                    &mut |queries, member| member.send(queries, id, &submission),
                )
            }
            Action::Stop(id) => {
                let at = self.runtime.now();
                run(false, "stop agent session turn", &mut |queries, member| {
                    member.stop(queries, &actor, id, at)
                })
            }
            Action::ReportReader(branch) => {
                let at = self.runtime.now();
                run(
                    false,
                    "report agent branch reader",
                    &mut |queries, member| member.report_reader(queries, branch, at),
                )
            }
            Action::Hide(id) => {
                let at = self.runtime.now();
                run(false, "hide agent session tab", &mut |queries, member| {
                    member.hide(queries, user, id, at)
                })
            }
            Action::Show(id) => run(false, "show agent session tab", &mut |queries, member| {
                member.show(queries, user, id)
            }),
            Action::StartBranches(query) => {
                run(true, "read start branches", &mut |queries, member| {
                    member.start_branches(queries, &query)
                })
            }
        }
    }
}

impl AgentSessionsService {
    fn member_access(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        actor: UserId,
    ) -> Result<ProjectMember<'_>> {
        let access: &dyn ProjectAccess = &ProjectReader { actor: Some(actor) };
        let (project, role) = access.read(queries, project)?;
        Ok(ProjectMember {
            project,
            role: role.ok_or(ApiError::NotFound)?,
            entitlements: self.entitlements.as_ref(),
            runtime: self.runtime.as_ref(),
            turns: self.turns.as_deref(),
        })
    }
}
