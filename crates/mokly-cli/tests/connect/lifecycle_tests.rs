//! Test Connect's forced shutdown and run folder cleanup.

use std::fs;
use std::future::ready;
use std::sync::Arc;

use futures_util::StreamExt;
use mokly_link::socket::{LinkEnd, Lost};
use mokly_link::wire::status::{ServeState, StatusLine};
use tokio::sync::{mpsc, oneshot};
use tokio_util::sync::CancellationToken;

use super::doubles::{IdleRunner, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::guarded;
use super::lifecycle_fixture::{AgentDrop, HeldRunner, RunningLifecycle, run_folder};
use super::run_tests::next_serve;
use super::signal_fixture::ControlledSignals;

#[tokio::test]
async fn connect_second_signal_ends_while_the_stop_is_held_and_drops_each_agent() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let inputs = prepared(&host.endpoint);
        let run_folder = run_folder(&inputs).to_owned();
        let (started, mut agent_started) = mpsc::unbounded_channel();
        let (stopping, mut runner_stopping) = mpsc::unbounded_channel();
        let second_delivered = CancellationToken::new();
        let still_stopping = CancellationToken::new();
        let agent_drop = Arc::new(AgentDrop::default());
        let runner = Arc::new(HeldRunner {
            started,
            stopping,
            second_delivered: second_delivered.clone(),
            still_stopping: still_stopping.clone(),
            agent_drop: agent_drop.clone(),
        });
        let (source, signals, _deliveries) = ControlledSignals::channel(second_delivered);
        let mut run = RunningLifecycle::start(inputs, runner, Box::new(source), agent_drop);
        let _serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        assert_eq!(agent_started.recv().await, Some(()));

        signals.send(0).unwrap();
        // Keep the status stream open through socket shutdown to avoid a host stream reset.
        let goodbye = (&mut status)
            .filter(|line| ready(*line == StatusLine::Goodbye))
            .next()
            .await;
        assert_eq!(goodbye, Some(StatusLine::Goodbye));
        let release = runner_stopping.recv().await.unwrap();
        assert_eq!(
            run.finished.try_recv(),
            Err(oneshot::error::TryRecvError::Empty)
        );

        signals.send(1_000).unwrap();
        let finished = tokio::select! {
            result = &mut run.finished => Some(result.unwrap()),
            _ = still_stopping.cancelled() => None,
        };
        assert!(
            finished.is_some(),
            "Connect kept waiting for the runner after the second signal"
        );
        let finished = finished.unwrap();
        run.thread.join().unwrap();
        assert_eq!(finished.status, 0);
        assert!(
            finished.agent_dropped,
            "Connect must drop the agent task before it returns"
        );
        assert!(
            finished.run_folder_existed_at_drop,
            "Connect deleted the run folder before the agent task dropped"
        );
        assert_eq!(release.send(()), Err(()));
        assert!(!run_folder.try_exists().unwrap());
        assert_eq!(link.ended.await, LinkEnd::Lost(Lost::Ended));
    })
    .await;
}

#[tokio::test]
async fn connect_warns_with_the_cause_when_it_cannot_delete_the_run_folder() {
    guarded(async {
        let host = TestHost::start(vec![ExchangeReply::Status(403, None)], vec![]).await;
        let inputs = prepared(&host.endpoint);
        let run_folder = run_folder(&inputs).to_owned();
        fs::remove_dir(&run_folder).unwrap();
        fs::write(&run_folder, "").unwrap();

        let (source, _signals, _deliveries) = ControlledSignals::channel(CancellationToken::new());
        let mut run = RunningLifecycle::start(
            inputs,
            Arc::new(IdleRunner),
            Box::new(source),
            Arc::new(AgentDrop::default()),
        );
        let finished = (&mut run.finished).await.unwrap();
        run.thread.join().unwrap();
        let stderr = run.output.lines(true);
        fs::remove_file(&run_folder).unwrap();

        assert_eq!(finished.status, 1);
        assert!(matches!(
            run.starts.try_recv(),
            Err(mpsc::error::TryRecvError::Disconnected)
        ));
        assert_eq!(
            stderr,
            [
                "[mokly/connect-refused] The host refused the exchange with status 403.\n".to_owned(),
                format!(
                    "! Connect could not delete the agent runner files: Not a directory (os error 20) at path {run_folder:?}.\n"
                ),
            ]
        );
    })
    .await;
}
