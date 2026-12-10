//! Check restart delays and shutdown ordering with a controlled runner.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use async_trait::async_trait;
use futures_util::{StreamExt, poll};
use http::{Request, StatusCode};
use mokly_cli::connect::runner::supervisor::EmbeddedRunner;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::exchange::ConnectCode;
use mokly_link::wire::status::{ServeState, StatusLine};
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use tokio::sync::{mpsc, oneshot};

use super::doubles::{Running, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::{full, guarded};
use super::run_tests::next_serve;

#[tokio::test]
async fn connect_runner_failure_warns_and_restarts_after_the_pause() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (started, mut starts) = mpsc::unbounded_channel();
        let (force_stopping, mut force_stops) = mpsc::unbounded_channel();
        let calls = Arc::new(Mutex::new(Vec::new()));
        let runner = Arc::new(FailOnce {
            started,
            failed: AtomicBool::new(false),
            force_stopping,
            calls: calls.clone(),
        });
        let mut run = Running::start_with_runner(prepared(&host.endpoint), runner);
        let serve = run.starts.recv().await.unwrap();
        let _link = host.opened.recv().await.unwrap();
        assert_eq!(starts.recv().await, Some(()));
        let (first, force_stop) = tokio::select! {
            release = force_stops.recv() => ("force stop", release),
            _ = run.runner_pauses.recv() => ("pause", None),
        };
        assert_eq!(
            first, "force stop",
            "runner pause requested before agent force stop"
        );
        assert_eq!(
            run.runner_pauses.try_recv().map(|pause| pause.duration),
            Err(mpsc::error::TryRecvError::Empty)
        );
        let warning =
            ["! The agent runner stopped: [runner-core] runner task failed. Retrying in 1 s.\n"];
        assert_eq!(
            run.output.lines(true),
            warning,
            "runner warning waited for the agent force stop"
        );
        force_stop.unwrap().send(()).unwrap();
        let pause = run.runner_pauses.recv().await.unwrap();
        calls.lock().unwrap().push("delay");
        assert_eq!(pause.duration, Duration::from_secs(1));
        assert_eq!(starts.try_recv(), Err(mpsc::error::TryRecvError::Empty));
        assert_eq!(run.output.lines(true), warning);
        pause.release.send(()).unwrap();
        assert_eq!(starts.recv().await, Some(()));
        run.stop.request();
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert_eq!(
            *calls.lock().unwrap(),
            [
                "start",
                "stop",
                "restart force stop",
                "restart force stop end",
                "delay",
                "start",
                "stop",
                "final force stop"
            ]
        );
    })
    .await;
}

#[tokio::test]
async fn connect_runner_exit_with_no_error_warns_that_it_exited_for_a_short_code() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let mut prepared = prepared(&host.endpoint);
        prepared.settings.code = ConnectCode::new("e").unwrap();
        let mut run = Running::start_with_runner(prepared, Arc::new(ExitAtOnce));
        let serve = run.starts.recv().await.unwrap();
        let _link = host.opened.recv().await.unwrap();
        let _pause = run.runner_pauses.recv().await.unwrap();
        assert_eq!(
            run.output.lines(true),
            ["! The agent runner stopped: it exited. Retrying in 1 s.\n"]
        );
        run.stop.request();
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
    })
    .await;
}

#[tokio::test]
async fn connect_runner_graceful_stop_lets_the_restart_force_stop_finish() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (started, mut starts) = mpsc::unbounded_channel();
        let (force_stopping, mut force_stops) = mpsc::unbounded_channel();
        let calls = Arc::new(Mutex::new(Vec::new()));
        let runner = Arc::new(FailOnce {
            started,
            failed: AtomicBool::new(false),
            force_stopping,
            calls: calls.clone(),
        });
        let mut run = Running::start_with_runner(prepared(&host.endpoint), runner);
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(starts.recv().await, Some(()));
        let release = force_stops.recv().await.unwrap();
        run.stop.request();
        // The link cancels the session stop before the goodbye line reaches the host, so the
        // release comes after the cancel. A supervisor that drops the restart force stop on
        // the cancel makes this send fail, and the call list then has no end.
        while status.next().await.expect("status ended before goodbye") != StatusLine::Goodbye {}
        let _ = release.send(());
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert_eq!(
            *calls.lock().unwrap(),
            [
                "start",
                "stop",
                "restart force stop",
                "restart force stop end",
                "final force stop"
            ]
        );
    })
    .await;
}

#[tokio::test]
async fn connect_sends_goodbye_then_waits_for_runner_and_serve_before_close() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (stopping, mut runner_stops) = mpsc::unbounded_channel();
        let mut run =
            Running::start_with_runner(prepared(&host.endpoint), Arc::new(HoldStop(stopping)));
        let mut serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut ended = link.ended;
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        run.stop.request();
        let release = runner_stops.recv().await.unwrap();
        while status.next().await.expect("status ended before goodbye") != StatusLine::Goodbye {}
        assert_eq!(poll!(&mut serve.stopped), Poll::Pending);
        assert_eq!(poll!(&mut ended), Poll::Pending);
        assert_eq!(
            link.link
                .screen(Request::get("/").body(full("")).unwrap())
                .await
                .ok()
                .map(|response| response.status()),
            Some(StatusCode::SERVICE_UNAVAILABLE)
        );
        release.send(()).unwrap();
        serve.stopped.await.unwrap();
        assert_eq!(poll!(&mut ended), Poll::Pending);
        serve.release.send(()).unwrap();
        assert_eq!(
            ended.await,
            LinkEnd::PeerClosed(Close {
                code: CloseCode::NORMAL,
                reason: String::new()
            })
        );
        assert_eq!((&mut run.task).await.unwrap(), 0);
    })
    .await;
}

/// Fail the first start at once, record each call, and hold the restart force stop.
/// Record the end of that force stop after the test releases it.
struct FailOnce {
    started: mpsc::UnboundedSender<()>,
    failed: AtomicBool,
    force_stopping: mpsc::UnboundedSender<oneshot::Sender<()>>,
    calls: Arc<Mutex<Vec<&'static str>>>,
}

#[async_trait]
impl EmbeddedRunner for FailOnce {
    async fn run(
        &self,
        _: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        self.calls.lock().unwrap().push("start");
        self.started.send(()).unwrap();
        if !self.failed.swap(true, Ordering::Relaxed) {
            self.calls.lock().unwrap().push("stop");
            return Err(Error::Task);
        }
        shutdown.await;
        self.calls.lock().unwrap().push("stop");
        Ok(())
    }

    async fn force_stop_agents(&self) {
        self.calls.lock().unwrap().push("final force stop");
    }

    async fn force_stop_agents_for_restart(&self) {
        self.calls.lock().unwrap().push("restart force stop");
        let (release, wait) = oneshot::channel();
        self.force_stopping.send(release).unwrap();
        wait.await.unwrap();
        self.calls.lock().unwrap().push("restart force stop end");
    }
}

/// End each start at once with no error.
struct ExitAtOnce;

#[async_trait]
impl EmbeddedRunner for ExitAtOnce {
    async fn run(
        &self,
        _: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        _: Shutdown,
    ) -> Result<(), Error> {
        Ok(())
    }

    async fn force_stop_agents(&self) {}

    async fn force_stop_agents_for_restart(&self) {}
}

struct HoldStop(mpsc::UnboundedSender<oneshot::Sender<()>>);

#[async_trait]
impl EmbeddedRunner for HoldStop {
    async fn run(
        &self,
        _: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        shutdown.await;
        let (release, stop) = oneshot::channel();
        self.0.send(release).unwrap();
        stop.await.unwrap();
        Ok(())
    }

    async fn force_stop_agents(&self) {}

    async fn force_stop_agents_for_restart(&self) {}
}
