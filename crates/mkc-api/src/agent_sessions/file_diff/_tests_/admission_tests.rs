//! File diff admission across a sandbox replacement between store reads.

#![allow(clippy::unwrap_used)]

use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::{Role, SessionAgent, Visibility};
use mkc_store_interface::agent_branch_list::{AgentBranchRead, BranchSandboxLink};
use mkc_store_interface::agent_receipt_projection::RunnerReceiptJson;
use mkc_store_interface::agent_sandboxes::BranchSandboxFact;
use mkc_store_interface::agent_sessions::{
    AgentBranch, AgentSession, AgentSessionsMock, SessionActivity, SessionActor, SessionStart,
};
use mkc_store_interface::agent_turns::{AgentTurnEndReceipt, AgentTurnsMock};
use mkc_store_interface::grant::{Grant, GrantsMock};
use mkc_store_interface::member::MembersMock;
use mkc_store_interface::project::{Project, ProjectsMock};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::agent_turns::fixtures::AT;
use crate::error::{AgentSessionError, ApiError};

use super::{DiffTarget, admit};

const PROJECT: ProjectId = ProjectId(Uuid::from_u128(1));
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(2));
const READER: UserId = UserId(Uuid::from_u128(3));
const BRANCH: Uuid = Uuid::from_u128(4);
const SESSION: Uuid = Uuid::from_u128(5);
const TURN: Uuid = Uuid::from_u128(6);

#[test]
fn file_diff_rejects_a_sandbox_replaced_between_store_reads() {
    let actor = SessionActor {
        id: READER,
        name: "Reader".into(),
    };
    let branch = AgentBranch {
        id: BRANCH,
        project_id: PROJECT,
        name: "reader/feature".into(),
        start_branch: "main".into(),
        creator: actor.clone(),
        created_at: AT,
    };
    let session = AgentSession {
        start: SessionStart {
            id: SESSION,
            project_id: PROJECT,
            agent_branch_id: BRANCH,
            agent: SessionAgent::Claude,
            starter: actor,
            created_at: AT,
        },
        branch: branch.name.clone(),
        title: None,
        last_sequence: 1,
        activity: SessionActivity::Idle,
        latest_turn_login_id: None,
    };
    let mut queries = Unimock::new((
        ProjectsMock::project
            .some_call(matching!(&PROJECT))
            .returns(Ok(Some(Project {
                id: PROJECT,
                organization_id: WORKSPACE,
                name: "Project".into(),
                slug: "project".parse().unwrap(),
                repository: "owner/project".into(),
                config_path: "mokly.config.json".into(),
                visibility: Visibility::Private,
                require_approval: false,
                automatic_builds: false,
                version: 1,
            }))),
        MembersMock::members
            .some_call(matching!(&WORKSPACE))
            .returns(Ok(Vec::new())),
        GrantsMock::grants
            .some_call(matching!(&PROJECT))
            .returns(Ok(vec![Grant {
                id: Uuid::from_u128(7).into(),
                project_id: PROJECT,
                user_id: READER,
                role: Role::Reviewer,
                version: 1,
            }])),
        AgentSessionsMock::agent_session
            .some_call(matching!(&PROJECT, &SESSION))
            .returns(Ok(Some(session))),
        AgentTurnsMock::agent_turn_end_receipt
            .some_call(matching!(&SESSION, &TURN))
            .returns(Ok(Some(AgentTurnEndReceipt {
                receipt: receipt(),
                sandbox_id: Uuid::from_u128(8),
                sandbox_ended: false,
            }))),
        AgentSessionsMock::agent_branch_read
            .some_call(matching!(&PROJECT, &BRANCH))
            .returns(Ok(Some(AgentBranchRead {
                branch,
                commits: 0,
                on_github: true,
                pull_request: None,
                sandbox_id: Some(Uuid::from_u128(9)),
                sandbox: BranchSandboxFact::Running,
                sandbox_link: Some(BranchSandboxLink {
                    id: Uuid::from_u128(10),
                    online: true,
                    serve: None,
                }),
            }))),
    ));
    let target = DiffTarget {
        project: PROJECT,
        session: SESSION,
        turn: TURN,
        index: 0,
    };
    let result = admit(&mut queries, READER, &target).map(|plan| plan.link_id);
    assert!(
        matches!(
            result,
            Err(ApiError::AgentSession(AgentSessionError::SandboxLost))
        ),
        "expected sandbox lost, got {result:?}"
    );
}

fn receipt() -> RunnerReceiptJson {
    RunnerReceiptJson(
        json!({
            "stream_id": "test-stream", "event_number": 1,
            "delivery": {
                "ended_turn": {"threadId": SESSION, "turnId": TURN},
                "event": {"Builtin": {
                    "type": "event", "streamId": "test-stream", "eventNumber": 1, "occurredAt": 0,
                    "event": {
                        "type": "turn.completed", "threadId": SESSION, "turnId": TURN,
                        "state": "finished", "durationMs": 1, "userMessageIds": [],
                        "omittedFileCount": 0, "files": [
                            {"rootId": "repo", "path": "src/real.ts", "change": "modified",
                             "added": 1, "removed": 0}
                        ]
                    }
                }}
            }
        })
        .to_string(),
    )
}
