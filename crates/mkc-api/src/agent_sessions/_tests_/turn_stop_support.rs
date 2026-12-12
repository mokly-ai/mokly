//! Seed and read turns for the API pass tests.

use std::iter::once;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use chrono::{DateTime, Utc};
use diesel::{QueryDsl, RunQueryDsl};
use mkc_agent_sandboxes::passes::service::MinutePasses;
use mkc_auth::runtime::{Runtime, RuntimeMock};
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_db::schema::agent_turns::agent_turns;
use mkc_publications::build_worker::service::BuildShutdown;
use mkc_store_interface::agent_runner_commands::NewRunnerCommand;
use mkc_store_interface::agent_session_events::{TurnEndCause, TurnEndEvent, TurnEndState};
use mkc_store_interface::agent_sessions::{SessionActor, SessionEventKind};
use mkc_store_interface::agent_turns::{NewAgentTurn, TurnStopCause};
use mkc_store_interface::error;
use mkc_store_interface::store::{Callback, Queries};
use runner_protocol::commands::{BuiltinCommand, Command};
use serde_json::Value;
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::agent_runners::RunnerCommands;
use crate::agent_runners::composition::command_writer;
use crate::agent_runners::fixtures::open_commands;
use crate::agent_turns::runtime;
use crate::agent_turns::service::{AgentTurnService, DatabaseAgentTurns};
use crate::agent_turns::time_limits;
use crate::api_transaction;
use crate::secret_sealing::KeyRing;

use super::fixture_records::{id, now};
use super::support::{Fixture, Reader};

const KEY_ID: &str = "session-fixture";
const KEY: [u8; 32] = [18; 32];

pub(super) struct TurnPasses {
    clock: Arc<dyn Runtime>,
    entitlements: Arc<dyn Entitlements>,
    pub(super) turns: Arc<dyn AgentTurnService>,
    commands: Arc<dyn RunnerCommands>,
}

impl TurnPasses {
    pub(super) fn new(fixture: &Fixture, at: DateTime<Utc>) -> Self {
        let ids = AtomicU64::new(100);
        let clock: Arc<dyn Runtime> = Arc::new(
            Unimock::new((
                RuntimeMock::now.each_call(matching!()).returns(at),
                RuntimeMock::id
                    .each_call(matching!())
                    .answers_arc(Arc::new(move |_| {
                        Uuid::from_u128(ids.fetch_add(1, Ordering::Relaxed).into())
                    })),
            ))
            .no_verify_in_drop(),
        );
        let keys = Arc::new(KeyRing::new([(KEY_ID.to_owned(), KEY)]).unwrap().unwrap());
        let entitlements = Arc::new(DatabaseEntitlements::default());
        let commands = command_writer(keys, clock.clone());
        let turns = Arc::new(DatabaseAgentTurns {
            issuer: fixture.model_gateway.as_ref().unwrap().issuer.clone(),
            entitlements: entitlements.clone(),
            commands: commands.clone(),
        });
        Self {
            clock,
            entitlements,
            turns,
            commands,
        }
    }

    pub(super) fn time_limits(&self, fixture: &Fixture) {
        time_limits::run(
            fixture.store.as_ref(),
            self.clock.as_ref(),
            self.turns.as_ref(),
            &BuildShutdown::default(),
        )
        .unwrap();
    }

    pub(super) fn sandboxes(&self, fixture: &Fixture) -> MinutePasses {
        let work = runtime::compose(
            fixture.store.clone(),
            self.clock.clone(),
            self.turns.clone(),
            self.commands.clone(),
            Arc::new(Notify::new()),
        );
        MinutePasses {
            store: fixture.store.clone(),
            runtime: self.clock.clone(),
            provider: Arc::new(Unimock::new(())),
            entitlements: self.entitlements.clone(),
            turns: Some(work.sandbox_turns),
        }
    }
}

pub(super) fn seed_turn(
    fixture: &Fixture,
    session: &Value,
    number: u128,
    expires_at: DateTime<Utc>,
    stop_cause: Option<TurnStopCause>,
) -> NewAgentTurn {
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap();
    let turn = NewAgentTurn {
        id: Uuid::from_u128(number),
        session_id: id(&session["id"]),
        sandbox_id: sandbox.id,
        model: Default::default(),
        effort: Default::default(),
        stop_cause,
        login_id: "fixture-login".into(),
        token_digest: format!("fixture-digest-{number}"),
        started_at: now(),
        expires_at,
        github_grant_id: None,
    };
    write(fixture, |queries| queries.insert_agent_turn(&turn));
    assert_waiting(fixture, turn.session_id, 1);
    turn
}

pub(super) fn seed_command(fixture: &Fixture, turn: &NewAgentTurn) {
    seed_commands(fixture, turn, &[format!("turn-{}", turn.id)]);
}

pub(super) fn seed_commands(fixture: &Fixture, turn: &NewAgentTurn, ids: &[String]) {
    write(fixture, |queries| {
        for id in ids {
            assert!(queries.queue_agent_runner_command(&NewRunnerCommand {
                sandbox_id: turn.sandbox_id,
                command_id: id.clone(),
                turn_id: turn.id.to_string(),
                secret_key_id: KEY_ID.to_owned(),
                sealed: vec![0],
                created_at: turn.started_at,
            })?);
        }
        Ok(())
    });
}

pub(super) fn seed_steer(fixture: &Fixture, turn: &NewAgentTurn) -> Uuid {
    let message = Uuid::from_u128(90);
    write(fixture, |queries| {
        queries.append_agent_session_event(
            turn.session_id,
            now(),
            &SessionEventKind::Message {
                actor: SessionActor {
                    id: Reader::Owner.id(),
                    name: Reader::Owner.name().to_owned(),
                },
                message_id: message,
                body: "Please use a short title".to_owned(),
                model: turn.model,
                effort: turn.effort,
            },
        )?;
        assert_eq!(
            queries.assign_agent_session_messages(turn.session_id, &[message], turn.id)?,
            1
        );
        Ok(())
    });
    message
}

pub(super) fn assert_stop(fixture: &Fixture, turn: &NewAgentTurn) {
    let queue = open_commands(fixture.store.as_ref(), turn.sandbox_id, KEY_ID, KEY);
    assert_eq!(queue.len(), 1);
    let stops: Vec<_> = queue
        .iter()
        .filter_map(|command| match command {
            Command::Builtin(BuiltinCommand::Stop(stop)) => Some((
                stop.command_id.as_str().to_owned(),
                stop.turn_id.as_str().to_owned(),
                stop.thread_id.as_str().to_owned(),
            )),
            _ => None,
        })
        .collect();
    assert_eq!(
        stops,
        [(
            format!("stop-{}", turn.id),
            turn.id.to_string(),
            turn.session_id.to_string()
        )]
    );
}

pub(super) fn assert_end(
    fixture: &Fixture,
    turn: &NewAgentTurn,
    at: DateTime<Utc>,
    duration_ms: u64,
    cause: TurnEndCause,
    later: &[SessionEventKind],
) {
    assert_eq!(ended(fixture, turn.id).1, Some(at));
    let events = api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read the turn's log",
        |queries| Ok(queries.agent_session_events(turn.session_id, 1, 20)?),
    )
    .unwrap();
    let expected = SessionEventKind::TurnEnd(TurnEndEvent {
        turn_id: turn.id.to_string(),
        thread: None,
        state: TurnEndState::Stopped,
        cause: Some(cause),
        duration_ms,
        files: Vec::new(),
        omitted_file_count: 0,
        files_unavailable: true,
        error: None,
        end_reason: None,
    });
    let kinds: Vec<_> = events
        .into_iter()
        .filter_map(|event| match event.kind {
            SessionEventKind::Message { .. } => None,
            kind => Some(kind),
        })
        .collect();
    let expected: Vec<_> = once(expected).chain(later.iter().cloned()).collect();
    assert_eq!(kinds, expected);
}

pub(super) fn ended(fixture: &Fixture, turn: Uuid) -> (Option<String>, Option<DateTime<Utc>>) {
    agent_turns::table
        .find(turn)
        .select((agent_turns::stop_cause, agent_turns::ended_at))
        .first(&mut fixture.connection())
        .unwrap()
}

pub(super) fn queued_ids(fixture: &Fixture, sandbox: Uuid) -> Vec<String> {
    api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read the stop queue",
        |queries| {
            Ok(queries
                .waiting_agent_runner_commands(sandbox)?
                .into_iter()
                .map(|command| command.command_id)
                .collect())
        },
    )
    .unwrap()
}

pub(super) fn assert_waiting(fixture: &Fixture, session: Uuid, count: usize) {
    let waiting = api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read waiting messages",
        |queries| Ok(queries.waiting_agent_session_messages(session)?.len()),
    )
    .unwrap();
    assert_eq!(waiting, count);
}

pub(super) fn write(
    fixture: &Fixture,
    mut work: impl FnMut(&mut dyn Queries) -> error::Result<()>,
) {
    fixture.store.transaction(&mut Callback(&mut work)).unwrap();
}
