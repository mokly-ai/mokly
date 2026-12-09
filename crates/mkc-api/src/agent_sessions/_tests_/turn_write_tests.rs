//! Session write authorization and the log event for Stop.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use mkc_billing::entitlements::EntitlementsMock;
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, Role, SessionAgent, Visibility};
use mkc_store_interface::agent_sandboxes::AgentSandboxesMock;
use mkc_store_interface::agent_session_messages::{AgentSessionMessagesMock, SessionMessage};
use mkc_store_interface::agent_sessions::{
    AgentSession, AgentSessionsMock, SessionActivity, SessionActor, SessionEvent, SessionEventKind,
    SessionStart,
};
use mkc_store_interface::project::Project;
use serde_json::json;
use unimock::{Clause, MockFn, Unimock, matching};
use uuid::Uuid;

use crate::agent_turns::fixtures::{AT, pool};
use crate::agent_turns::service::{AgentTurnServiceMock, SendTarget};
use crate::error::{AgentSessionError, ApiError};
use crate::error_data::AgentLoginRequired;

use super::super::service::ProjectMember;
use super::Submission;

const SESSION: Uuid = Uuid::from_u128(1);
const BRANCH: Uuid = Uuid::from_u128(2);
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(3));
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(4));

fn row() -> AgentSession {
    AgentSession {
        start: SessionStart {
            id: SESSION,
            project_id: PROJECT,
            agent_branch_id: BRANCH,
            agent: SessionAgent::Claude,
            starter: SessionActor {
                id: Uuid::from_u128(5).into(),
                name: "Starter".into(),
            },
            created_at: AT,
        },
        branch: "starter/lima-1234".into(),
        title: None,
        last_sequence: 1,
        activity: SessionActivity::Waiting,
    }
}

fn submission() -> Submission {
    Submission {
        actor: row().start.starter,
        at: AT,
        message: SessionMessage {
            id: Uuid::from_u128(6),
            body: "Change the header".into(),
            model: Default::default(),
            effort: Default::default(),
        },
    }
}

fn project() -> Project {
    Project {
        id: PROJECT,
        organization_id: WORKSPACE,
        name: "Project".into(),
        slug: "project".parse().unwrap(),
        repository: "owner/project".into(),
        config_path: "mokly.config.json".into(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    }
}

fn member(double: &Unimock) -> ProjectMember<'_> {
    ProjectMember {
        project: project(),
        role: Role::Member,
        entitlements: double,
        runtime: double,
        turns: Some(double),
    }
}

#[test]
fn send_stops_at_the_first_starter_role_plan_minutes_or_login_refusal() {
    let double = Unimock::new(());
    let mut message = submission();
    message.actor.id = Uuid::nil().into();
    let new_session = || {
        AgentSessionsMock::agent_session
            .some_call(matching!((&PROJECT, &SESSION, at) if *at == AT))
            .returns(Ok(Some(row())))
    };
    let result = member(&double).send(&mut Unimock::new(new_session()), SESSION, &message);
    assert!(matches!(result, Err(ApiError::PermissionDenied)));

    let message = submission();
    let mut reviewer = member(&double);
    reviewer.role = Role::Reviewer;
    let result = reviewer.send(&mut Unimock::new(new_session()), SESSION, &message);
    assert!(matches!(result, Err(ApiError::PermissionDenied)));

    let mut private = member(&double);
    private.project.visibility = Visibility::Private;
    let lock = || {
        AgentSessionsMock::lock_agent_session_plan
            .some_call(matching!(&WORKSPACE))
            .returns(Ok(Some(Plan::Free)))
    };
    let result = private.send(
        &mut Unimock::new((new_session(), lock())),
        SESSION,
        &message,
    );
    let Err(ApiError::PlanRequired(data)) = result else {
        panic!("expected private project refusal");
    };
    assert_eq!(data.required_plan, Plan::Team);

    let mut spent = pool(Plan::Free);
    spent.minutes_spent = true;
    let double = Unimock::new(
        EntitlementsMock::read_agent_pool
            .some_call(matching!((_, &WORKSPACE, at) if *at == AT))
            .returns(Ok(spent)),
    );
    let result = member(&double).send(
        &mut Unimock::new((new_session(), lock())),
        SESSION,
        &message,
    );
    let Err(ApiError::AgentSession(AgentSessionError::MinutesSpent(data))) = result else {
        panic!("expected minutes refusal");
    };
    assert_eq!((data.plan, data.minutes), (Plan::Free, 300));

    let double = Unimock::new((
        EntitlementsMock::read_agent_pool
            .some_call(matching!((_, &WORKSPACE, at) if *at == AT))
            .returns(Ok(pool(Plan::Free))),
        AgentTurnServiceMock::send_target
            .some_call(matching!((_, None, &SESSION, at) if *at == AT))
            .returns(Ok(SendTarget::Wait)),
        AgentTurnServiceMock::admit_login
            .some_call(matching!(_, _, _, _))
            .returns(Err(ApiError::AgentSession(
                AgentSessionError::LoginRequired(AgentLoginRequired {
                    plan: Plan::Free,
                    credits_spent: false,
                    resets_at: None,
                }),
            ))),
    ));
    let mut queries = Unimock::new((
        new_session(),
        lock(),
        AgentSandboxesMock::lock_agent_branch_sandbox
            .some_call(matching!(&BRANCH))
            .returns(Ok(None)),
    ));
    let result = member(&double).send(&mut queries, SESSION, &message);
    let Err(ApiError::AgentSession(AgentSessionError::LoginRequired(data))) = result else {
        panic!("expected login refusal before the sandbox limit");
    };
    assert_eq!(
        serde_json::to_value(data).unwrap(),
        json!({"plan": "free", "creditsSpent": false, "resetsAt": null}),
    );
}

#[test]
fn stop_appends_an_event_only_when_it_drops_a_message() {
    let actor = row().start.starter;
    let double = Unimock::new(());
    let kind = SessionEventKind::Stop {
        actor: actor.clone(),
    };
    let appended = kind.clone();
    check_stop(&actor, &double, 0, ());
    check_stop(
        &actor,
        &double,
        1,
        AgentSessionsMock::append_agent_session_event
            .next_call(matching!((&SESSION, at, _) if *at == AT))
            .answers_arc(Arc::new(move |_, _, _, event| {
                assert_eq!(event, &kind);
                Ok(SessionEvent {
                    sequence: 2,
                    created_at: AT,
                    kind: appended.clone(),
                })
            })),
    );
}

fn check_stop(actor: &SessionActor, double: &Unimock, dropped: usize, write: impl Clause) {
    let mut queries = Unimock::new((
        AgentSessionsMock::agent_session
            .next_call(matching!((&PROJECT, &SESSION, at) if *at == AT))
            .returns(Ok(Some(row()))),
        AgentSessionsMock::lock_agent_session_plan
            .next_call(matching!(&WORKSPACE))
            .returns(Ok(Some(Plan::Free))),
        AgentSandboxesMock::lock_agent_branch_sandbox
            .next_call(matching!(&BRANCH))
            .returns(Ok(None)),
        AgentSessionsMock::lock_agent_session
            .next_call(matching!((&PROJECT, &SESSION, at) if *at == AT))
            .returns(Ok(Some(row()))),
        AgentSessionMessagesMock::drop_waiting_agent_session_messages
            .next_call(matching!((&SESSION, at) if *at == AT))
            .returns(Ok(dropped)),
        write,
    ));
    member(double)
        .stop(&mut queries, actor, SESSION, AT)
        .unwrap();
}
