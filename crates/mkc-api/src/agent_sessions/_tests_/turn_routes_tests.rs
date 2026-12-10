//! Queue writes and log events through the session routes.

#![allow(clippy::panic)]

use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::AgentLoginOwner;
use mkc_store_interface::store::Callback;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::turns::Effort;
use serde_json::json;

use crate::agent_logins::tests::{item, put, sealing_keys};
use crate::agent_runners::fixtures::open_commands;

use super::fixture_records::id;
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, action, branch, get, one, post};

const KEY_ID: &str = "agent-session-test";
const KEY: [u8; 32] = [18; 32];

pub(super) fn keys() -> Option<Fixture> {
    Fixture::with_agent_logins(sealing_keys(&[(KEY_ID.into(), KEY)]), false)
}

pub(super) async fn add_login(fixture: &Fixture) {
    let target = item(&format!("/v1/workspaces/{WORKSPACE}/agent-logins"));
    fixture
        .response(
            put(
                Reader::Owner,
                &target,
                &json!({"kind": "api-key", "apiKey": "test-agent-login"}),
            ),
            200,
        )
        .await;
}

pub(super) fn remove_login(fixture: &Fixture) {
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.delete_agent_login(
                AgentLoginOwner::Organization(WORKSPACE),
                SessionAgent::Claude,
            )
        }))
        .unwrap();
}

#[tokio::test]
async fn running_sandbox_queues_turn_message_and_stop_with_log_events() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let starter = Reader::Member;
    let session = fixture.start(starter).await;
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap().id;
    let path = one(PROJECT, &session);
    let send = format!("{path}/messages");
    let stop = format!("{path}/stop");
    let events = format!("{path}/events");
    fixture.finish_sandbox_starts();
    let next = fixture
        .response(
            post(starter, &send, json!({"body": "Use the short title"})),
            201,
        )
        .await;
    let queued = open_commands(fixture.store.as_ref(), sandbox, KEY_ID, KEY);
    assert_eq!(
        queued.len(),
        2,
        "one turn and one command for the second message"
    );
    let Command::Builtin(BuiltinCommand::Turn(turn)) = &queued[0] else {
        panic!("first command must start the turn");
    };
    let turn_id = turn.turn_id.as_str();
    assert_eq!(turn.thread_id.as_str(), session["id"]);
    assert_eq!(turn.command_id.as_str(), format!("turn-{turn_id}"));
    assert_eq!(turn.choice.model, "opus");
    assert_eq!(turn.choice.effort, Effort::High);
    assert!(!turn.choice.fast);
    assert_eq!(turn.message.text, "First message");
    let instructions = turn.instructions.as_deref().unwrap();
    assert!(instructions.contains("Mokly MCP server"));
    let author = turn.commit_author.as_ref().unwrap();
    assert_eq!(
        (&*author.name, &*author.email),
        ("Editor-3", "3+Editor-3@users.noreply.github.com")
    );

    remove_login(&fixture);
    let steered = fixture
        .response(
            post(
                starter,
                &send,
                json!({"body": "Keep the subtitle", "model": "sonnet", "effort": "low"}),
            ),
            201,
        )
        .await;
    fixture.response(action(starter, &stop), 204).await;
    fixture.response(action(starter, &stop), 204).await;
    let queued = open_commands(fixture.store.as_ref(), sandbox, KEY_ID, KEY);
    let [
        _,
        Command::Builtin(BuiltinCommand::Message(waiting)),
        Command::Builtin(BuiltinCommand::Message(steer)),
        Command::Builtin(BuiltinCommand::Stop(stopped)),
    ] = queued.as_slice()
    else {
        panic!("expected the turn, two message commands and one stop");
    };
    assert_eq!(waiting.message.id.as_str(), next["messageId"]);
    assert_eq!(steer.message.id.as_str(), steered["messageId"]);
    assert_eq!(steer.message.text, "Keep the subtitle");
    assert_eq!(
        steer.command_id.as_str(),
        format!("message-{}-{turn_id}", steer.message.id.as_str())
    );
    assert_eq!(stopped.command_id.as_str(), format!("stop-{turn_id}"));

    let page = fixture.response(get(Some(starter), &events), 200).await;
    let log = page["items"].as_array().unwrap();
    let kinds: Vec<_> = log
        .iter()
        .map(|entry| entry["kind"].as_str().unwrap())
        .collect();
    assert_eq!(kinds, ["message", "message", "turn", "message", "stop"]);
    assert_eq!(log[2]["turnId"], turn_id);
    assert_eq!(
        log[2]["messageIds"],
        json!([log[0]["messageId"], next["messageId"]])
    );
    let read = fixture.response(get(Some(starter), &path), 200).await;
    assert_eq!(read["activity"], "stopping");
}

#[tokio::test]
async fn message_waits_while_the_sandbox_starts() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let session = fixture.start(Reader::Owner).await;
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap().id;
    let path = one(PROJECT, &session);
    fixture
        .response(
            post(
                Reader::Owner,
                &format!("{path}/messages"),
                json!({"body": "Wait for the sandbox"}),
            ),
            201,
        )
        .await;
    let read = fixture.response(get(Some(Reader::Owner), &path), 200).await;
    let commands = open_commands(fixture.store.as_ref(), sandbox, KEY_ID, KEY);
    assert_eq!((&read["activity"], commands.len()), (&json!("waiting"), 0));
}

#[tokio::test]
async fn new_session_on_running_sandbox_uses_its_composer_choice() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let session = fixture.start(Reader::Owner).await;
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap().id;
    fixture.finish_sandbox_starts();
    let path = format!("{}/sessions", branch(PROJECT, &session["agentBranchId"]));
    let added = fixture
        .response(
            post(
                Reader::Owner,
                &path,
                json!({"message": "Change the card", "model": "haiku", "effort": "xhigh"}),
            ),
            201,
        )
        .await;
    let commands = open_commands(fixture.store.as_ref(), sandbox, KEY_ID, KEY);
    let [Command::Builtin(BuiltinCommand::Turn(turn))] = commands.as_slice() else {
        panic!("expected one turn for the new session");
    };
    assert_eq!(turn.thread_id.as_str(), added["id"]);
    assert_eq!(turn.choice.model, "haiku");
    assert_eq!(turn.choice.effort, Effort::Xhigh);
    assert_eq!(added["activity"], "running");
}
