//! Exercise real runner offers, turns, replay, and MCP registration over the link.

use std::fs;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_cli::connect::runner::supervisor::ComposedRunner;
use mokly_link::host::HostClose;
use mokly_link::wire::status::ServeState;
use runner_agents::CLAUDE_VERSION;
use runner_core::protocol::credentials::LoginKind;
use runner_core::protocol::handshake::AgentOffer;
use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::turns::Agent;
use runner_core::protocol::wire::Count;
use serde_json::json;
use tempfile::TempDir;

use super::claude;
use super::doubles::{Running, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::guarded;
use super::run_tests::next_serve;
use super::runner_backend::{
    accept, completed, hello, numbered, open, ready, turn, turn_end, welcome,
};
use super::serve_double::Started;

const UNUSED_GATEWAY: &str = "http://127.0.0.1:9/v1/model/claude";

#[tokio::test]
async fn connect_runner_hello_reaches_the_receiver_with_checkout_and_claude() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, true);
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let receiver = accept(link.link.as_ref()).await;
        let hello = receiver.hello();
        assert_eq!(hello.runner_id.as_str(), fixture.checkout_id);
        assert_eq!(hello.capabilities, []);
        assert_eq!(
            hello
                .roots
                .iter()
                .map(|root| root.as_str())
                .collect::<Vec<_>>(),
            ["checkout"]
        );
        assert_eq!(
            hello.agents,
            [AgentOffer {
                agent: Agent::Claude,
                version: CLAUDE_VERSION.into(),
                login_kinds: vec![LoginKind::Token, LoginKind::ApiKey],
            }]
        );
        assert_eq!(agent_lines(&run), [offered()]);
        finish(run, serve).await;
    })
    .await;
}

#[tokio::test]
async fn connect_runner_completes_two_threads_on_one_channel() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, true);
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
        for (thread, id) in [("thread-a", "turn-a"), ("thread-b", "turn-b")] {
            transport
                .send(&turn(thread, id, UNUSED_GATEWAY, None))
                .await
                .unwrap();
        }
        let mut ends = Vec::new();
        for _ in 0..2 {
            let (turn, state) = turn_end(transport.as_ref()).await;
            ends.push((
                turn.thread_id.as_str().to_owned(),
                turn.turn_id.as_str().to_owned(),
                state,
            ));
        }
        ends.sort_by(|left, right| left.0.cmp(&right.0));
        assert_eq!(
            ends,
            [
                ("thread-a".into(), "turn-a".into(), TurnEndState::Finished),
                ("thread-b".into(), "turn-b".into(), TurnEndState::Finished),
            ]
        );
        finish(run, serve).await;
    })
    .await;
}

#[tokio::test]
async fn connect_runner_replays_unconfirmed_events_after_socket_reconnect() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open, UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, true);
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let first = host.opened.recv().await.unwrap();
        let transport = open(first.link.as_ref()).await;
        let first_hello = hello(transport.as_ref()).await;
        welcome(transport.as_ref(), &first_hello, Count::ZERO).await;
        let mut unconfirmed = vec![numbered(transport.as_ref()).await];
        transport
            .send(&turn("replay-thread", "replay-turn", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        loop {
            let event = numbered(transport.as_ref()).await;
            let end = completed(&event.event);
            unconfirmed.push(event);
            if let Some((turn, state)) = end {
                assert_eq!(turn.turn_id.as_str(), "replay-turn");
                assert_eq!(state, TurnEndState::Finished);
                break;
            }
        }
        assert_eq!(unconfirmed[0].header.event_number.get(), 1);
        first.link.close(HostClose::ShuttingDown);
        let second = host.opened.recv().await.unwrap();
        let transport = open(second.link.as_ref()).await;
        let second_hello = hello(transport.as_ref()).await;
        assert_eq!(second_hello.stream_id, first_hello.stream_id);
        assert_eq!(second_hello.process_start_id, first_hello.process_start_id);
        welcome(transport.as_ref(), &second_hello, Count::ZERO).await;
        for event in unconfirmed {
            assert_eq!(numbered(transport.as_ref()).await, event);
        }
        assert_eq!(agent_lines(&run), [offered()]);
        finish(run, serve).await;
    })
    .await;
}

#[tokio::test]
async fn connect_runner_uses_the_same_mcp_origin_before_ready_and_after_restart() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, true);
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        let transport = open(link.link.as_ref()).await;
        welcome(
            transport.as_ref(),
            &hello(transport.as_ref()).await,
            Count::ZERO,
        )
        .await;
        ready(transport.as_ref()).await;

        transport
            .send(&turn("thread-a", "early", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        assert_eq!(turn_end(transport.as_ref()).await.1, TurnEndState::Finished);
        let checkout = fixture.root.path().join("checkout");
        let before = claude::record(&checkout)["mokly"].clone();
        assert_eq!(before["command"], json!(fixture.executable));
        assert_eq!(before["args"], json!(["mcp"]));
        let origin = &before["env"]["MOKLY_SERVE_ORIGIN"];
        assert!(
            origin.is_string(),
            "the fixed origin is available before Serve"
        );
        let origin = origin.as_str().unwrap();
        let url = reqwest::Url::parse(origin).unwrap();
        assert_eq!((url.scheme(), url.host_str()), ("http", Some("127.0.0.1")));
        assert_ne!(url.port(), None);

        let first = "127.0.0.1:43127".parse().unwrap();
        let second = "127.0.0.1:43128".parse().unwrap();
        serve.ready(first);
        assert!(matches!(
            next_serve(&mut status).await,
            ServeState::Ready { .. }
        ));
        serve.crash();
        assert_eq!(
            next_serve(&mut status).await,
            ServeState::Stopped {
                retry_in_seconds: 1
            }
        );
        run.pauses.recv().await.unwrap().release.send(()).unwrap();
        let serve = run.starts.recv().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        serve.ready(second);
        assert!(matches!(
            next_serve(&mut status).await,
            ServeState::Ready { .. }
        ));
        transport
            .send(&turn("thread-b", "late", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        assert_eq!(turn_end(transport.as_ref()).await.1, TurnEndState::Finished);
        assert_eq!(claude::record(&checkout)["mokly"], before);
        finish(run, serve).await;
    })
    .await;
}

#[tokio::test]
async fn connect_runner_reports_claude_not_offered_when_missing() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let fixture = Fixture::start(&host.endpoint, false);
        let mut run = fixture.run;
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let receiver = accept(link.link.as_ref()).await;
        assert_eq!(receiver.hello().agents, []);
        assert_eq!(
            agent_lines(&run),
            [format!(
                "Mokly connect agent claude: not offered, needs {CLAUDE_VERSION}\n"
            )]
        );
        finish(run, serve).await;
    })
    .await;
}

struct Fixture {
    run: Running,
    root: TempDir,
    checkout_id: String,
    executable: PathBuf,
}

impl Fixture {
    fn start(endpoint: &str, with_claude: bool) -> Self {
        let root = TempDir::new().unwrap();
        let checkout = root.path().join("checkout");
        fs::create_dir(&checkout).unwrap();
        let mut prepared = prepared(endpoint);
        prepared.checkout.root = checkout.clone();
        prepared.checkout.config = checkout.join("mokly.config.json");
        prepared.runner.as_mut().unwrap().claude =
            with_claude.then(|| claude::install(&root.path().join("bin"), false));
        let checkout_id = prepared.checkout_id.clone();
        let executable = prepared.bundled.executable.clone();
        Self {
            run: Running::start_with_runner(prepared, Arc::new(ComposedRunner)),
            root,
            checkout_id,
            executable,
        }
    }
}

async fn host(upgrades: Vec<UpgradeReply>) -> TestHost {
    TestHost::start(vec![ExchangeReply::Accept], upgrades).await
}

async fn finish(mut run: Running, serve: Started) {
    run.stop.request();
    serve.finish().await;
    assert_eq!((&mut run.task).await.unwrap(), 0);
}

fn agent_lines(run: &Running) -> Vec<String> {
    run.output
        .lines(false)
        .into_iter()
        .filter(|line| line.starts_with("Mokly connect agent "))
        .collect()
}

fn offered() -> String {
    format!("Mokly connect agent claude {CLAUDE_VERSION}: offered\n")
}
