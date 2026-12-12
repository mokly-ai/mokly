//! The idle pass.

use mkc_agent_sandboxes::passes::service::SandboxPasses;
use mkc_store_interface::agent_sessions::{SessionActor, SessionEventKind};
use mkc_store_interface::agent_turns::NewAgentTurn;
use unimock::Unimock;
use uuid::Uuid;

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::workers::passes;

#[tokio::test(start_paused = true)]
async fn a_running_sandbox_pauses_after_ten_minutes_with_no_turn_reader_or_event() {
    let fixture = Fixture::new();
    let [idle, edge, turn, reader, event] = [1, 2, 3, 4, 5].map(|number| {
        let sandbox = fixture.insert(fixture.branch(project(1), number), number, base());
        fixture.make_running(sandbox);
        fixture.renewed(sandbox, time(600));
        sandbox
    });
    fixture.read_by_a_reader(edge, time(60));
    fixture.read_by_a_reader(reader, time(61));
    fixture.write(|queries| {
        queries.insert_agent_turn(&NewAgentTurn {
            id: Uuid::from_u128(601),
            session_id: turn.branch.sessions[1],
            sandbox_id: turn.id,
            model: Default::default(),
            effort: Default::default(),
            stop_cause: None,
            login_id: "login".into(),
            token_digest: "digest-601".into(),
            started_at: time(30),
            expires_at: time(7230),
            github_grant_id: None,
        })
    });
    fixture.write(|queries| {
        let message = SessionEventKind::Message {
            actor: SessionActor {
                id: Uuid::from_u128(1).into(),
                name: "Starter".into(),
            },
            message_id: Uuid::from_u128(701),
            body: "Make the header blue".into(),
            model: Default::default(),
            effort: Default::default(),
        };
        queries.append_agent_session_event(event.branch.sessions[1], time(61), &message)
    });
    fixture.runtime.advance_to(time(660)).await;

    let mocks = Unimock::new(());
    passes(&fixture, &mocks).run_once().await;

    let states = [idle, edge, turn, reader, event].map(|sandbox| {
        let row = fixture.row(sandbox);
        (row.state, row.job)
    });
    let paused = || ("paused".to_owned(), Some("pause".to_owned()));
    let running = || ("running".to_owned(), None);
    assert_eq!(
        states,
        [paused(), paused(), running(), running(), running()]
    );
}
