//! Check signal copies and signal delivery while the command thread blocks.

use std::future::ready;
use std::io::ErrorKind;
use std::sync::Arc;

use futures_util::StreamExt;
use mokly_cli::connect::signals::SystemSignals;
use mokly_link::socket::{Close, CloseCode, LinkEnd, Lost};
use mokly_link::wire::status::{ServeState, StatusLine};
use rustix::process::{Signal, getpid, kill_process};
use tokio::sync::{mpsc, oneshot};
use tokio::time::timeout;
use tokio_util::sync::CancellationToken;

use super::doubles::prepared;
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::{GUARD, guarded};
use super::lifecycle_fixture::{HeldRunner, RunningLifecycle, run_folder};
use super::run_tests::next_serve;
use super::signal_fixture::{BlockingRunner, ControlledSignals, ObservedClock};

#[tokio::test]
async fn connect_counts_a_signal_within_one_second_of_the_first_as_the_same_stop() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (started, mut agent_started) = mpsc::unbounded_channel();
        let (stopping, mut runner_stopping) = mpsc::unbounded_channel();
        let (force_stopping, mut runner_force_stopping) = mpsc::unbounded_channel();
        let second_delivered = CancellationToken::new();
        let agent_drop = Arc::default();
        let inputs = prepared(&host.endpoint);
        let run_folder = run_folder(&inputs).to_owned();
        let runner = Arc::new(HeldRunner {
            started,
            stopping,
            force_stopping,
            second_delivered: second_delivered.clone(),
            still_stopping: CancellationToken::new(),
            agent_drop: Arc::clone(&agent_drop),
            run_folder,
        });
        let (source, signals, mut deliveries) = ControlledSignals::channel(second_delivered);
        let mut run = RunningLifecycle::start(inputs, runner, Box::new(source), agent_drop);
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        assert_eq!(agent_started.recv().await, Some(()));

        signals.send(0).unwrap();
        assert_eq!(deliveries.recv().await, Some(0));
        let goodbye = (&mut status)
            .filter(|line| ready(*line == StatusLine::Goodbye))
            .next()
            .await;
        assert_eq!(goodbye, Some(StatusLine::Goodbye));
        let release = runner_stopping.recv().await.unwrap();

        signals.send(999).unwrap();
        assert_eq!(deliveries.recv().await, Some(999));
        let runner_released = release.send(());
        let serve_stopped = serve.stopped.await;
        let serve_released = serve.release.send(());
        assert_eq!(
            link.ended.await,
            LinkEnd::PeerClosed(Close {
                code: CloseCode::NORMAL,
                reason: String::new(),
            }),
            "A copy of the first stop signal must allow a normal link close"
        );
        assert_eq!(runner_released, Ok(()));
        assert_eq!(serve_stopped, Ok(()));
        assert_eq!(serve_released, Ok(()));
        let force_release = runner_force_stopping
            .recv()
            .await
            .expect("Connect did not start the runner force stop");
        assert_eq!(force_release.send(()), Ok(()));
        let finished = (&mut run.finished).await.unwrap();
        assert_eq!(finished.status, 0);
        assert!(
            finished.agent_dropped,
            "The agent must end through force stop on the graceful path"
        );
        assert!(
            finished.run_folder_existed_at_drop,
            "Connect deleted the run folder before the agent ended"
        );
        run.thread.join().unwrap();
    })
    .await;
}

#[tokio::test]
async fn connect_keeps_two_real_signals_while_its_command_thread_is_blocked() {
    let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
    let inputs = prepared(&host.endpoint);
    let folder = run_folder(&inputs).to_owned();
    let (clock, mut observed) = ObservedClock::new();
    let clock = Arc::new(clock);
    let source = SystemSignals::new(clock.clone());
    let (runner, block) = BlockingRunner::new();
    let mut run =
        RunningLifecycle::start(inputs, Arc::new(runner), Box::new(source), Arc::default());
    let (_serve, link, _status) = guarded(async {
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        block.start.send(()).unwrap();
        block.blocked.await.unwrap();
        (serve, link, status)
    })
    .await;

    kill_process(getpid(), Signal::INT).unwrap();
    assert_eq!(
        timeout(GUARD, observed.recv()).await.ok().flatten(),
        Some(0),
        "Connect did not record the first stop signal while its command thread was blocked"
    );
    clock.set(1_000);
    kill_process(getpid(), Signal::INT).unwrap();
    assert_eq!(
        timeout(GUARD, observed.recv()).await.ok().flatten(),
        Some(1_000),
        "Connect did not record the second stop signal while its command thread was blocked"
    );
    assert_eq!(
        run.finished.try_recv(),
        Err(oneshot::error::TryRecvError::Empty)
    );
    block.release.send(()).unwrap();

    guarded(async {
        assert_eq!((&mut run.finished).await.unwrap().status, 0);
        run.thread.join().unwrap();
        // The forced stop drops the socket without a close. While the command
        // thread was blocked, host frames could wait unread on that socket, and
        // then the kernel ends it with a reset in place of an end of stream.
        let ended = link.ended.await;
        assert!(
            matches!(
                ended,
                LinkEnd::Lost(
                    Lost::Ended
                        | Lost::Io {
                            kind: ErrorKind::ConnectionReset
                        }
                )
            ),
            "expected the forced end of the socket: {ended:?}"
        );
        assert!(!folder.try_exists().unwrap());
    })
    .await;
}
