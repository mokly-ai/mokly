//! Give two Connect processes the same checkout and machine ID state folder.

use std::path::Path;

use mokly_link::host::HostConnection;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use runner_core::protocol::handshake::Hello;
use runner_core::protocol::turn_events::{TurnContext, TurnEndState};
use runner_core::protocol::wire::Count;
use tempfile::TempDir;
use tokio::io::AsyncReadExt;

use super::claude::{self, ClaudeMode};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::guarded;
use super::process_fixture::{checkout_with_viewer, start};
use super::process_path::Tool;
use super::runner_backend::{hello, open, ready, turn, turn_end, welcome};
use super::runner_fixture::UNUSED_GATEWAY;

#[tokio::test]
async fn connect_separate_runs_of_one_checkout_do_not_replay_earlier_events() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let home = TempDir::new().unwrap();
        let stub = home.path().join("bin");
        claude::install(&stub, ClaudeMode::Complete);
        checkout_with_viewer(checkout.path());
        let mut host = TestHost::start(
            vec![ExchangeReply::Accept, ExchangeReply::Accept],
            vec![UpgradeReply::Open, UpgradeReply::Open],
        )
        .await;

        let (first_hello, first_end) =
            run_turn(&mut host, checkout.path(), home.path(), &stub, "first-turn").await;
        assert_eq!(first_end.turn_id.as_str(), "first-turn");
        let (second_hello, second_end) = run_turn(
            &mut host,
            checkout.path(),
            home.path(),
            &stub,
            "second-turn",
        )
        .await;
        assert_eq!(second_hello.runner_id, first_hello.runner_id);
        assert_eq!(second_end.turn_id.as_str(), "second-turn");
        assert_ne!(second_hello.stream_id, first_hello.stream_id);
    })
    .await;
}

async fn run_turn(
    host: &mut TestHost,
    checkout: &Path,
    home: &Path,
    stub: &Path,
    turn_id: &str,
) -> (Hello, TurnContext) {
    let (child, _stdout, mut stderr) = start(
        checkout,
        home,
        &host.endpoint,
        "plain",
        Some(stub),
        &[Tool::Git, Tool::Python],
    );
    let HostConnection { link, ended } = host.opened.recv().await.unwrap();
    let transport = open(link.as_ref()).await;
    let hello = hello(transport.as_ref()).await;
    welcome(transport.as_ref(), &hello, Count::ZERO).await;
    ready(transport.as_ref()).await;
    transport
        .send(&turn(turn_id, turn_id, UNUSED_GATEWAY, None))
        .await
        .unwrap();
    let (turn, state) = turn_end(transport.as_ref()).await;
    assert_eq!(state, TurnEndState::Finished);
    let run_folder = child.run_folder();

    child.terminate();
    assert_eq!(
        ended.await,
        LinkEnd::PeerClosed(Close {
            code: CloseCode::NORMAL,
            reason: String::new()
        })
    );
    let mut errors = String::new();
    stderr.read_to_string(&mut errors).await.unwrap();
    assert_eq!(child.wait().await.code(), Some(0), "{errors}");
    assert!(
        !run_folder.try_exists().unwrap(),
        "Connect left its run folder at {run_folder:?}"
    );
    (hello, turn)
}
