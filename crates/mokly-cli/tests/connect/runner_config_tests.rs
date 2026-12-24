//! Check the settings and filter that Connect gives its real runner.

use std::fs;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
#[cfg(target_os = "linux")]
use std::{ffi::OsStr, path::PathBuf};

use runner_core::protocol::codec::Message;
use runner_core::protocol::commands::{BuiltinCommand, Command};
#[cfg(target_os = "linux")]
use runner_core::protocol::events::BuiltinEvent;
use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::wire::Count;

#[cfg(target_os = "linux")]
use super::claude;
use super::claude::ClaudeMode;
use super::host::{TOKEN, UpgradeReply};
use super::http::guarded;
#[cfg(target_os = "linux")]
use super::runner_backend::turn_outcome;
use super::runner_backend::{hello, open, ready, turn, turn_end, welcome};
use super::runner_fixture::{Fixture, UNUSED_GATEWAY, finish, host};

#[tokio::test]
async fn connect_runner_redacts_the_link_token_before_saving_state() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, Some(ClaudeMode::Complete));
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let transport = open(link.link.as_ref()).await;
        welcome(
            transport.as_ref(),
            &hello(transport.as_ref()).await,
            Count::ZERO,
        )
        .await;
        ready(transport.as_ref()).await;

        let mut command = turn("thread", "filtered-turn", UNUSED_GATEWAY, None);
        let Message::Command(Command::Builtin(BuiltinCommand::Turn(request))) = &mut command else {
            panic!("expected the fixture turn");
        };
        request.instructions = Some(format!("Keep this link text private: {TOKEN}"));
        transport.send(&command).await.unwrap();
        assert_eq!(turn_end(transport.as_ref()).await.1, TurnEndState::Finished);

        let state = fs::read_to_string(&fixture.state_file).unwrap();
        assert!(!state.contains(TOKEN), "the journal saved the link token");
        assert!(state.contains("Keep this link text private: [redacted]"));
        finish(run, serve).await;
    })
    .await;
}

#[cfg(target_os = "linux")]
#[tokio::test]
async fn connect_runner_registers_both_mcp_commands_from_a_non_utf8_executable() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let executable = PathBuf::from(OsStr::from_bytes(b"/binary/mokly-\xff"));
        let fixture = Fixture::with_executable(&host.endpoint, Some(ClaudeMode::Complete), executable.clone());
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let transport = open(link.link.as_ref()).await;
        welcome(transport.as_ref(), &hello(transport.as_ref()).await, Count::ZERO).await;
        ready(transport.as_ref()).await;
        transport.send(&turn("thread", "alias-turn", UNUSED_GATEWAY, None)).await.unwrap();
        let outcome = turn_outcome(transport.as_ref()).await;
        assert!(
            matches!(&outcome, Some(BuiltinEvent::TurnCompleted(end))
                if end.turn.turn_id.as_str() == "alias-turn" && end.state == TurnEndState::Finished),
            "expected the turn to finish: {outcome:?}"
        );
        let launch = claude::record(&fixture.checkout);
        let command = launch["mcp_helper"]["command"].as_str().unwrap();
        assert_eq!(fs::read_link(command).unwrap(), executable);
        assert_eq!(launch["mokly"]["command"], command);
        finish(run, serve).await;
    })
    .await;
}
