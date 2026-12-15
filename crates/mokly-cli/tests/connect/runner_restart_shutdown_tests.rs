//! Verify that a restart ends the stopped start and admits new agents.

use std::fs::File;
use std::future::pending;
use std::path::Path;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use mokly_cli::connect::runner::supervisor::{ComposedRunner, EmbeddedRunner};
use mokly_link::wire::status::ServeState;
use runner_core::protocol::events::{BuiltinEvent, Event};
use runner_core::protocol::wire::Count;
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use runner_transport::Transport;
use rustix::io::Errno;
use rustix::process::{Pid, test_kill_process};
use tokio::io::AsyncReadExt;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;
use tokio::time::timeout;

use super::claude::{self, ClaudeMode};
use super::host::UpgradeReply;
use super::http::{GUARD, guarded};
use super::run_tests::next_serve;
use super::runner_backend::{hello, numbered, open, ready, turn, welcome};
use super::runner_fixture::{Fixture, UNUSED_GATEWAY, host};

/// End the first real runner start the way a runner fault does, and run each later start.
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
        let task = tokio::spawn(async move {
            let _ = runner
                .run(settings, connector, helpers, filter, Box::pin(pending()))
                .await;
        });
        let _ = first_release.await;
        task.abort();
        let _ = task.await;
        Err(Error::Task)
    }

    async fn force_stop_agents(&self) {
        self.runner.force_stop_agents().await;
    }

    async fn force_stop_agents_for_restart(&self) {
        self.runner.force_stop_agents_for_restart().await;
    }
}

#[tokio::test]
async fn connect_restart_ends_the_agent_of_the_stopped_start_and_admits_new_agents() {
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
        let state_file = fixture.state_file.clone();
        let mut run = fixture.run;
        let _serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);

        let earlier = open(link.link.as_ref()).await;
        let earlier_turn = start_turn(earlier.as_ref(), "earlier-start-turn").await;
        assert!(
            matches!(earlier_turn, Event::Builtin(BuiltinEvent::TurnStarted(_))),
            "first runner start refused the agent: {earlier_turn:?}"
        );
        let (pid, mut monitor) = agent(&monitor_listener, &checkout).await;
        assert_eq!(test_kill_process(pid), Ok(()));

        release.send(()).unwrap();
        let first_pause = run.runner_pauses.recv().await.unwrap();
        assert_eq!(
            test_kill_process(pid),
            Err(Errno::SRCH),
            "restart pause began while the stopped start's agent still ran"
        );
        assert!(matches!(
            timeout(GUARD, monitor.read(&mut [0])).await,
            Ok(Ok(0))
        ));
        state_released(&state_file).await;
        first_pause.release.send(()).unwrap();

        let transport = open(link.link.as_ref()).await;
        let terminal = start_turn(transport.as_ref(), "new-start-turn").await;
        assert!(
            matches!(terminal, Event::Builtin(BuiltinEvent::TurnStarted(_))),
            "new runner start refused the agent: {terminal:?}"
        );
        let (second_pid, mut second_monitor) = agent(&monitor_listener, &checkout).await;

        run.stop.force();
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert_eq!(
            test_kill_process(second_pid),
            Err(Errno::SRCH),
            "final force stop did not reach the current agent"
        );
        assert!(matches!(
            timeout(GUARD, second_monitor.read(&mut [0])).await,
            Ok(Ok(0))
        ));
    })
    .await;
}

/// Accept the runner on a new channel, send one Claude turn, and return the start or the
/// failure of that turn. A later runner start first replays the events of earlier turns.
async fn start_turn(transport: &dyn Transport, turn_id: &str) -> Event {
    let hello = hello(transport).await;
    welcome(transport, &hello, Count::ZERO).await;
    ready(transport).await;
    transport
        .send(&turn("thread", turn_id, UNUSED_GATEWAY, None))
        .await
        .unwrap();
    loop {
        let event = numbered(transport).await.event;
        let turn = match &event {
            Event::Builtin(BuiltinEvent::TurnStarted(started)) => &started.turn,
            Event::Builtin(BuiltinEvent::TurnFailed(failed)) => &failed.turn,
            _ => continue,
        };
        if turn.turn_id.as_str() == turn_id {
            return event;
        }
    }
}

/// Accept the monitor socket of the latest agent and read the process ID that it recorded.
async fn agent(listener: &TcpListener, checkout: &Path) -> (Pid, TcpStream) {
    let (monitor, _) = listener.accept().await.unwrap();
    let pid = claude::record(checkout)["pid"].as_u64().unwrap();
    (Pid::from_raw(i32::try_from(pid).unwrap()).unwrap(), monitor)
}

/// Wait until the stopped runner start has released the runner state file.
///
/// A state save of that start can end after the start has returned, and the save
/// holds the lock of the state file until then. The real restart delay covers the
/// save, but this test releases the delay at once.
async fn state_released(state_file: &Path) {
    let mut lock = state_file.as_os_str().to_owned();
    lock.push(".lock");
    tokio::task::spawn_blocking(move || File::open(lock).unwrap().lock().unwrap())
        .await
        .unwrap();
}
