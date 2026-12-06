//! Verify that force stop reaches an agent from an earlier runner start.

use std::future::pending;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use mokly_cli::connect::runner::supervisor::{ComposedRunner, EmbeddedRunner};
use mokly_link::wire::status::ServeState;
use runner_core::protocol::events::{BuiltinEvent, Event};
use runner_core::protocol::wire::Count;
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use rustix::io::Errno;
use rustix::process::{Pid, test_kill_process};
use tokio::io::AsyncReadExt;
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio::time::timeout;

use super::claude::{self, ClaudeMode};
use super::host::UpgradeReply;
use super::http::{GUARD, guarded};
use super::run_tests::next_serve;
use super::runner_backend::{hello, numbered, open, ready, turn, welcome};
use super::runner_fixture::{Fixture, UNUSED_GATEWAY, host};

/// Keep the first real runner start alive while the supervisor starts another.
struct RestartedRunner {
    runner: Arc<ComposedRunner>,
    first_release: Mutex<Option<oneshot::Receiver<()>>>,
}

impl RestartedRunner {
    /// Create a wrapper and the release that ends its first supervisor start.
    fn new(runner: Arc<ComposedRunner>) -> (Self, oneshot::Sender<()>) {
        let (release, first_release) = oneshot::channel();
        (
            Self {
                runner,
                first_release: Mutex::new(Some(first_release)),
            },
            release,
        )
    }
}

#[async_trait]
impl EmbeddedRunner for RestartedRunner {
    async fn run(
        &self,
        settings: Settings,
        connector: Arc<dyn Connector>,
        helpers: HelperCommands,
        filter: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        let first_release = self.first_release.lock().unwrap().take();
        let Some(first_release) = first_release else {
            return self
                .runner
                .run(settings, connector, helpers, filter, shutdown)
                .await;
        };
        let runner = self.runner.clone();
        tokio::spawn(async move {
            let _ = runner
                .run(settings, connector, helpers, filter, Box::pin(pending()))
                .await;
        });
        let _ = first_release.await;
        Err(Error::Task)
    }

    async fn force_stop_agents(&self) {
        self.runner.force_stop_agents().await;
    }
}

#[tokio::test]
async fn connect_force_stop_reaches_an_agent_from_an_earlier_runner_start() {
    guarded(async {
        let mut host = host(vec![UpgradeReply::Open]).await;
        let monitor_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let (runner, release) = RestartedRunner::new(Arc::new(ComposedRunner::default()));
        let fixture = Fixture::with_runner(
            &host.endpoint,
            Some(ClaudeMode::HoldAfterEof(
                monitor_listener.local_addr().unwrap().port(),
            )),
            Arc::new(runner),
        );
        let checkout = fixture.checkout.clone();
        let mut run = fixture.run;
        let _serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);

        let transport = open(link.link.as_ref()).await;
        let hello = hello(transport.as_ref()).await;
        welcome(transport.as_ref(), &hello, Count::ZERO).await;
        ready(transport.as_ref()).await;
        transport
            .send(&turn("thread", "earlier-start-turn", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        loop {
            if matches!(
                numbered(transport.as_ref()).await.event,
                Event::Builtin(BuiltinEvent::TurnStarted(_))
            ) {
                break;
            }
        }
        let (mut monitor, _) = monitor_listener.accept().await.unwrap();
        let pid = claude::record(&checkout)["pid"].as_u64().unwrap();
        let pid = Pid::from_raw(i32::try_from(pid).unwrap()).unwrap();
        assert_eq!(test_kill_process(pid), Ok(()));

        release.send(()).unwrap();
        let first_pause = run.runner_pauses.recv().await.unwrap();
        first_pause.release.send(()).unwrap();
        let _second_pause = run.runner_pauses.recv().await.unwrap();

        run.stop.force();
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert_eq!(
            test_kill_process(pid),
            Err(Errno::SRCH),
            "force stop did not reach the agent from the earlier runner start"
        );
        assert!(matches!(
            timeout(GUARD, monitor.read(&mut [0])).await,
            Ok(Ok(0))
        ));
    })
    .await;
}
