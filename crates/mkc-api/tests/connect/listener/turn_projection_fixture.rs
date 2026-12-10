//! Seed waiting work and wait on project notices from the real application.

use mkc_api::connect::views::LinkGrant;
use mkc_domain::values::{Plan, Role};
use mkc_live_interface::relay::{InboundEvent, LiveRelay};
use mkc_live_pg::relay::PostgresRelay;
use mkc_store_interface::agent_sandboxes::BranchSandboxSetup;
use mkc_store_interface::agent_sessions::{SessionActor, SessionEvent, SessionEventKind};
use mkc_store_interface::member::Member;
use mkc_store_interface::user::User;
use mokly_link::machine::{LinkMachine, Machine};
use runner_protocol::commands::BuiltinCommand;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::turns::TurnCommand;
use serde_json::json;
use tokio::sync::broadcast;
use tokio::time::timeout;
use uuid::Uuid;

use crate::application_fixture::HttpApi;
use crate::fixture::{Harness, LINK_PATH, PROJECT, SANDBOX, WORKSPACE, now};
use crate::machine_fixture::{GUARD, Peer, board, guarded, serve_machine, target};
use crate::record_fixture::branch_of;

use super::runner_fixture::{Channel, Runner};

pub(super) const FIRST: Uuid = Uuid::from_u128(8_981);

#[derive(Clone, Copy)]
pub(super) struct Session {
    pub(super) id: Uuid,
    pub(super) branch: Uuid,
}

pub(super) fn waiting(db: &Harness) -> Session {
    db.record(SANDBOX);
    db.transaction(|q| {
        let mut workspace = q.organization(WORKSPACE)?.unwrap();
        workspace.plan = Plan::Team;
        q.save_organization(&workspace)?;
        let sandbox = q.agent_branch_sandbox(SANDBOX)?.unwrap();
        let job = sandbox.job.unwrap();
        assert!(q.set_agent_sandbox_setup(SANDBOX, job.id, BranchSandboxSetup::Done)?);
        assert!(q.finish_agent_sandbox_job(SANDBOX, job.id)?);
        let session = q
            .agent_session(PROJECT, sandbox.trigger_session_id)?
            .unwrap();
        let starter = &session.start.starter;
        q.insert_user(&User {
            id: starter.id,
            email: "turn-starter@example.com".into(),
            name: starter.name.clone(),
            created_at: now(),
        })?;
        q.insert_member(&Member {
            id: Uuid::from_u128(8_980).into(),
            organization_id: WORKSPACE,
            user_id: Some(starter.id),
            email: "turn-starter@example.com".into(),
            role: Role::Member,
            version: 1,
            expires_at: None,
        })?;
        q.append_agent_session_event(
            session.start.id,
            now(),
            &message(session.start.starter, FIRST, "Change the header"),
        )?;
        Ok(Session {
            id: session.start.id,
            branch: session.start.agent_branch_id,
        })
    })
}

pub(super) fn message(actor: SessionActor, id: Uuid, body: &str) -> SessionEventKind {
    SessionEventKind::Message {
        actor,
        message_id: id,
        body: body.into(),
        model: Default::default(),
        effort: Default::default(),
    }
}

pub(super) fn runner(db: &Harness) -> Runner {
    let link = db
        .stored_links()
        .into_iter()
        .find(|link| link.sandbox_id == SANDBOX)
        .unwrap();
    Runner::new(&link.checkout_id)
}

pub(super) async fn connect(api: &HttpApi, grant: &LinkGrant) -> Peer {
    let grant = LinkGrant {
        link_url: format!("{}{LINK_PATH}", api.origin.replacen("http://", "ws://", 1)),
        link_token: grant.link_token.clone(),
        host_origin: grant.host_origin.clone(),
        viewer_url: grant.viewer_url.clone(),
    };
    let target = target(&api.exchange_url(), &grant);
    let socket = guarded(LinkMachine.dial(&target)).await.unwrap();
    serve_machine(socket, board(&branch_of(SANDBOX)))
}

pub(super) async fn notices(
    database: &Harness,
) -> (PostgresRelay, broadcast::Receiver<InboundEvent>) {
    let relay = PostgresRelay::start(database.schema().scoped_url());
    let inbound = relay.subscribe();
    guarded(async {
        relay.readiness().wait_for(|ready| *ready).await.unwrap();
    })
    .await;
    (relay, inbound)
}

pub(super) async fn session_events(
    database: &Harness,
    inbound: &mut broadcast::Receiver<InboundEvent>,
    session: Session,
    matches: impl Fn(&[SessionEvent], i64) -> bool,
) -> Vec<SessionEvent> {
    let result = timeout(GUARD, async {
        loop {
            let (events, commits) = database.transaction(|q| {
                Ok((
                    q.agent_session_events(session.id, 0, 100)?,
                    q.agent_branch_read(PROJECT, session.branch)?
                        .unwrap()
                        .commits,
                ))
            });
            if matches(&events, commits) {
                break events;
            }
            let _ = inbound.recv().await.unwrap();
        }
    })
    .await;
    assert!(
        result.is_ok(),
        "projected events did not reach the expected state for session {}",
        session.id
    );
    result.unwrap()
}

pub(super) async fn open_turn(runner: &mut Runner, peer: &mut Peer) -> (Channel, TurnCommand) {
    let mut channel = runner.open(peer).await;
    runner
        .wait_for_confirmation(&mut channel, 4, "waiting turn and initial reply deltas")
        .await;
    let [BuiltinCommand::Turn(turn)] = channel.commands.as_slice() else {
        unreachable!("expected one turn command");
    };
    assert_eq!(turn.message.id.as_str(), FIRST.to_string());
    let turn = turn.as_ref().clone();
    (channel, turn)
}

pub(super) fn changes_report() -> BuiltinEvent {
    serde_json::from_value(json!({
        "type": "files.snapshot", "rootId": "repo", "report": "changes", "revision": 1,
        "partNumber": 1, "partCount": 1, "baseBranch": "main", "files": [],
        "summary": {"files": 0, "added": 0, "removed": 0}, "omitted": {"files": 0, "added": 0, "removed": 0},
        "unpushedCommits": 7, "uncommittedFileCount": 0
    })).unwrap()
}
