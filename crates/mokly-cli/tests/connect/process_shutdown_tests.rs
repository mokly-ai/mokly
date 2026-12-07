//! Force a Connect child to exit while its runner has an active agent process.

use std::future;

use futures_util::StreamExt;
use mokly_cli::connect::stop::SIGNAL_COPY_WINDOW;
use mokly_link::wire::status::StatusLine;
use runner_core::protocol::events::{BuiltinEvent, Event};
use runner_core::protocol::wire::Count;
use rustix::io::Errno;
use rustix::process::{Pid, Signal, test_kill_process};
use tempfile::TempDir;
use tokio::io::AsyncReadExt;
use tokio::net::TcpListener;
use tokio::time::{sleep, timeout};

use super::claude::{self, ClaudeMode};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::{GUARD, guarded};
use super::process_fixture::{checkout_with_viewer, start};
use super::process_path::Tool;
use super::runner_backend::{hello, numbered, open, ready, turn, welcome};
use super::runner_fixture::UNUSED_GATEWAY;

#[tokio::test]
async fn connect_sighup_then_sigint_kills_the_active_agent_and_removes_the_run_folder() {
    let checkout = TempDir::new().unwrap();
    let home = TempDir::new().unwrap();
    let (_child, mut monitor, run_folder, pid) = guarded(async {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let stub_bin = home.path().join("bin");
        claude::install(
            &stub_bin,
            ClaudeMode::HoldAfterEof(listener.local_addr().unwrap().port()),
        );
        checkout_with_viewer(checkout.path());
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (child, _stdout, _stderr) = start(
            checkout.path(),
            home.path(),
            &host.endpoint,
            "plain",
            Some(&stub_bin),
            &[Tool::Git, Tool::Python],
        );
        let link = host.opened.recv().await.unwrap();
        let status = link.link.open_status().await.unwrap();
        let transport = open(link.link.as_ref()).await;
        welcome(
            transport.as_ref(),
            &hello(transport.as_ref()).await,
            Count::ZERO,
        )
        .await;
        ready(transport.as_ref()).await;
        transport
            .send(&turn("thread", "active-turn", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        while !matches!(
            numbered(transport.as_ref()).await.event,
            Event::Builtin(BuiltinEvent::TurnStarted(_))
        ) {}
        let (monitor, _) = listener.accept().await.unwrap();
        let pid = claude::record(checkout.path())["pid"].as_u64().unwrap();
        let pid = Pid::from_raw(i32::try_from(pid).unwrap()).unwrap();
        let run_folder = child.run_folder();

        child.signal(Signal::HUP);
        assert_eq!(
            status
                .filter(|line| future::ready(*line == StatusLine::Goodbye))
                .next()
                .await,
            Some(StatusLine::Goodbye),
            "status ended before goodbye"
        );
        // The binary uses a real clock. Let the first signal's copy window end.
        sleep(SIGNAL_COPY_WINDOW).await;
        child.signal(Signal::INT);
        assert_eq!(child.wait().await.code(), Some(0));
        (child, monitor, run_folder, pid)
    })
    .await;

    let read = timeout(GUARD, monitor.read(&mut [0])).await;
    assert!(
        matches!(read, Ok(Ok(0))),
        "Claude survived the forced Connect exit: {read:?}"
    );
    assert_eq!(
        test_kill_process(pid),
        Err(Errno::SRCH),
        "Connect exited before reaping the active agent"
    );
    assert!(
        !run_folder.try_exists().unwrap(),
        "Connect left its run folder at {run_folder:?}"
    );
}
