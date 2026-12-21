//! Test Connect's forced shutdown and run folder cleanup.

use std::fs;
use std::future::ready;
use std::os::unix::fs::PermissionsExt;
use std::sync::Arc;

use async_trait::async_trait;
use futures_util::StreamExt;
use mokly_cli::connect::runner::supervisor::EmbeddedRunner;
use mokly_link::socket::{LinkEnd, Lost};
use mokly_link::wire::status::{ServeState, StatusLine};
use runner_core::{
    Connector, Error, FileSettings, HelperCommands, OutputFilter, Settings, Shutdown,
};
use tokio::sync::{mpsc, oneshot};
use tokio_util::sync::CancellationToken;

use super::doubles::{IdleRunner, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::guarded;
use super::lifecycle_fixture::{AgentDrop, HeldRunner, RunningLifecycle, run_folder};
use super::run_tests::next_serve;
use super::signal_fixture::{ControlledSignals, UnavailableSignals};

#[tokio::test]
async fn connect_runner_uses_private_attachments_folder_and_removes_it_at_exit() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let inputs = prepared(&host.endpoint);
        let run_folder = run_folder(&inputs).to_owned();
        let attachments_dir = run_folder.join("attachments");
        let (report, mut settings) = mpsc::unbounded_channel();
        let (source, signals, _deliveries) = ControlledSignals::channel(CancellationToken::new());
        let mut run = RunningLifecycle::start(
            inputs,
            Arc::new(ReportFileSettings(report)),
            Box::new(source),
            Arc::new(AgentDrop::default()),
        );
        let serve = run.starts.recv().await.unwrap();
        let _link = host.opened.recv().await.unwrap();
        let files = settings.recv().await.unwrap();
        assert_eq!(
            files.attachments_dir.as_deref(),
            Some(attachments_dir.as_path())
        );
        assert!(attachments_dir.is_absolute());
        assert!(!files.context_folder);
        let metadata = fs::metadata(&attachments_dir).unwrap();
        assert!(metadata.is_dir());
        assert_eq!(metadata.permissions().mode() & 0o7777, 0o700);
        fs::write(attachments_dir.join("message.txt"), b"attachment").unwrap();

        signals.send(0).unwrap();
        serve.finish().await;
        let finished = run.finished.await.unwrap();
        run.thread.join().unwrap();

        assert_eq!(finished.status, 0);
        assert!(!attachments_dir.try_exists().unwrap());
        assert!(!run_folder.try_exists().unwrap());
    })
    .await;
}

#[tokio::test]
async fn connect_second_signal_waits_for_force_stopped_agents_before_deleting_run_folder() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let inputs = prepared(&host.endpoint);
        let run_folder = run_folder(&inputs).to_owned();
        let (started, mut agent_started) = mpsc::unbounded_channel();
        let (stopping, mut runner_stopping) = mpsc::unbounded_channel();
        let (force_stopping, mut runner_force_stopping) = mpsc::unbounded_channel();
        let second_delivered = CancellationToken::new();
        let still_stopping = CancellationToken::new();
        let agent_drop = Arc::new(AgentDrop::default());
        let runner = Arc::new(HeldRunner {
            started,
            stopping,
            force_stopping,
            second_delivered: second_delivered.clone(),
            still_stopping: still_stopping.clone(),
            agent_drop: agent_drop.clone(),
            run_folder: run_folder.clone(),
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
        let force_release = tokio::select! {
            result = &mut run.finished => panic!(
                "Connect returned before force stop released the agent: {result:?}"
            ),
            _ = still_stopping.cancelled() => panic!(
                "The runner kept handling the second signal instead of waiting for force stop"
            ),
            release = runner_force_stopping.recv() => release.expect(
                "Connect did not start the runner force stop"
            ),
        };
        assert_eq!(
            run.finished.try_recv(),
            Err(oneshot::error::TryRecvError::Empty),
            "Connect returned before force stop released the agent"
        );
        assert_eq!(
            force_release.send(()),
            Ok(()),
            "force stop did not wait for the agent"
        );
        let finished = (&mut run.finished).await.unwrap();
        run.thread.join().unwrap();
        assert_eq!(finished.status, 0);
        assert!(
            finished.agent_dropped,
            "Connect must end the agent through force stop before it returns"
        );
        assert!(
            finished.run_folder_existed_at_drop,
            "Connect deleted the run folder before the agent ended"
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
        fs::remove_dir_all(&run_folder).unwrap();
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

#[tokio::test]
async fn connect_fails_with_server_failed_before_the_exchange_when_signals_cannot_open() {
    guarded(async {
        let mut host = TestHost::start(Vec::new(), Vec::new()).await;
        let inputs = prepared(&host.endpoint);
        let run_folder = run_folder(&inputs).to_owned();

        let mut run = RunningLifecycle::start(
            inputs,
            Arc::new(IdleRunner),
            Box::new(UnavailableSignals),
            Arc::new(AgentDrop::default()),
        );
        let finished = (&mut run.finished).await.unwrap();
        run.thread.join().unwrap();

        assert_eq!(finished.status, 1);
        assert_eq!(
            run.output.lines(true),
            ["[mokly/server-failed] Connect could not handle terminal signals.\n"]
        );
        assert!(run.output.lines(false).is_empty());
        assert!(matches!(
            run.starts.try_recv(),
            Err(mpsc::error::TryRecvError::Disconnected)
        ));
        assert!(matches!(
            host.requests.try_recv(),
            Err(mpsc::error::TryRecvError::Empty)
        ));
        assert!(!run_folder.try_exists().unwrap());
    })
    .await;
}

/// Capture the file settings at runner startup and wait for shutdown.
struct ReportFileSettings(mpsc::UnboundedSender<FileSettings>);

#[async_trait]
impl EmbeddedRunner for ReportFileSettings {
    async fn run(
        &self,
        settings: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        self.0.send(settings.files).unwrap();
        shutdown.await;
        Ok(())
    }

    async fn force_stop_agents(&self) {}

    async fn force_stop_agents_for_restart(&self) {}
}
