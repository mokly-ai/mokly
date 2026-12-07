//! Check restart delays and shutdown ordering with a controlled runner.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::Poll;
use std::time::Duration;

use async_trait::async_trait;
use futures_util::{StreamExt, poll};
use http::{Request, StatusCode};
use mokly_cli::connect::runner::supervisor::EmbeddedRunner;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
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
        let runner = Arc::new(FailOnce {
            started,
            failed: AtomicBool::new(false),
        });
        let mut run = Running::start_with_runner(prepared(&host.endpoint), runner);
        let serve = run.starts.recv().await.unwrap();
        let _link = host.opened.recv().await.unwrap();
        assert_eq!(starts.recv().await, Some(()));
        let pause = run.runner_pauses.recv().await.unwrap();
        assert_eq!(pause.duration, Duration::from_secs(1));
        assert_eq!(starts.try_recv(), Err(mpsc::error::TryRecvError::Empty));
        assert_eq!(
            run.output.lines(true),
            ["! The agent runner stopped: [runner-core] runner task failed. Retrying in 1 s.\n"]
        );
        pause.release.send(()).unwrap();
        assert_eq!(starts.recv().await, Some(()));
        run.stop.request();
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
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

struct FailOnce {
    started: mpsc::UnboundedSender<()>,
    failed: AtomicBool,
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
        self.started.send(()).unwrap();
        if !self.failed.swap(true, Ordering::Relaxed) {
            return Err(Error::Task);
        }
        shutdown.await;
        Ok(())
    }

    async fn force_stop_agents(&self) {}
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
}
