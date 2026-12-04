//! Drive serve crashes and ready time through a fake process.

use std::path::{Path, PathBuf};
use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use async_trait::async_trait;
use futures_util::poll;
use mokly_link::machine::StatusBoard;
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState};
use mokly_model::output::repository::Repository;
use tokio::sync::{Semaphore, mpsc};
use tokio::time::advance;
use tokio_util::sync::CancellationToken;
use unimock::{MockFn, Unimock, matching};

use crate::connect::backoff::Pause;
use crate::connect::checkout::{BranchValue, Checkout};
use crate::connect::lines::{Lines, Output};
use crate::connect::serve::launch::{LaunchError, ServeEvent, ServeLauncher, ServeProcess};
use crate::connect::serve::select::{CliProbeMock, SelectedCli};
use crate::output::{Mode, Style};
use crate::redaction::Redactor;

use super::{ServeAddress, Supervisor};

#[tokio::test(start_paused = true)]
async fn connect_supervisor_caps_crash_delays_and_resets_after_healthy_ready_time() {
    let launcher = FakeLauncher::default();
    let probe = Unimock::new(
        CliProbeMock::candidate
            .each_call(matching!(_, _))
            .returns(None::<PathBuf>),
    );
    let pause = Waiting {
        durations: Mutex::new(Vec::new()),
        release: Semaphore::new(0),
    };
    let output = Arc::new(Capture::default());
    let sink: Arc<dyn Output> = output.clone();
    let address = ServeAddress::default();
    let bundled = SelectedCli {
        executable: "/binary/mokly".into(),
        source: ServeSource::Bundled,
        version: CliVersion::new("1.2.3").unwrap(),
    };
    let checkout = Checkout {
        root: "/site".into(),
        config: "/site/mokly.config.json".into(),
        config_path: "mokly.config.json".into(),
        repository: Repository {
            host: "git.example".into(),
            owner: "team".into(),
            name: "site".into(),
        },
        head_sha: "0123456789abcdef0123456789abcdef01234567".into(),
        branch: BranchValue::Detached,
        head_file: "/site/.git/HEAD".into(),
        head_contents: None,
    };
    let supervisor = Supervisor {
        launcher: &launcher,
        probe: &probe,
        bundled: &bundled,
        pause: &pause,
        checkout: &checkout,
        board: &StatusBoard::new(ServeState::Starting, None),
        address: &address,
        output: &sink,
        lines: Lines {
            output: output.as_ref(),
            style: &Style {
                mode: Mode::Plain,
                color: false,
                ascii: false,
                columns: 80,
            },
            redactor: &Redactor::default(),
        },
    };
    let stop = CancellationToken::new();
    let mut run = pin!(supervisor.run(&stop));
    let loopback = "127.0.0.1:43127".parse().unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    for (seconds_ready, expected_wait) in [
        (0, 1),
        (0, 2),
        (0, 4),
        (0, 8),
        (0, 16),
        (0, 30),
        (59, 30),
        (60, 1),
    ] {
        launcher.event(ServeEvent::Ready(loopback));
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(address.get(), Some(loopback));
        advance(Duration::from_secs(seconds_ready)).await;
        launcher.event(ServeEvent::Exited);
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(address.get(), None);
        assert_eq!(
            pause.durations.lock().unwrap().pop(),
            Some(Duration::from_secs(expected_wait))
        );
        pause.release.add_permits(1);
        assert_eq!(poll!(&mut run), Poll::Pending);
    }
    stop.cancel();
    assert_eq!(poll!(&mut run), Poll::Ready(()));
    assert_eq!(launcher.terminated.load(Ordering::SeqCst), 1);
    assert_eq!(
        *output.0.lock().unwrap(),
        vec!["Mokly connect serve: bundled 1.2.3\n"; 9]
    );
}

#[derive(Default)]
struct FakeLauncher {
    current: Mutex<Option<mpsc::UnboundedSender<ServeEvent>>>,
    terminated: std::sync::Arc<AtomicUsize>,
}

impl FakeLauncher {
    fn event(&self, event: ServeEvent) {
        self.current
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .send(event)
            .unwrap();
    }
}

impl ServeLauncher for FakeLauncher {
    fn start(
        &self,
        _: &SelectedCli,
        _: &Path,
        _: Arc<dyn Output>,
        _: &Redactor,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let (send, receive) = mpsc::unbounded_channel();
        *self.current.lock().unwrap() = Some(send);
        Ok(Box::new(FakeProcess {
            receive,
            terminated: self.terminated.clone(),
        }))
    }
}

struct FakeProcess {
    receive: mpsc::UnboundedReceiver<ServeEvent>,
    terminated: std::sync::Arc<AtomicUsize>,
}

#[async_trait]
impl ServeProcess for FakeProcess {
    async fn event(&mut self) -> ServeEvent {
        self.receive.recv().await.unwrap()
    }

    async fn stop(self: Box<Self>) {
        self.terminated.fetch_add(1, Ordering::SeqCst);
    }
}

struct Waiting {
    durations: Mutex<Vec<Duration>>,
    release: Semaphore,
}

#[async_trait]
impl Pause for Waiting {
    async fn wait(&self, delay: Duration) {
        self.durations.lock().unwrap().push(delay);
        self.release.acquire().await.unwrap().forget();
    }
}

#[derive(Default)]
struct Capture(Mutex<Vec<String>>);

impl Output for Capture {
    fn stdout(&self, text: &str) {
        self.0.lock().unwrap().push(text.into());
    }

    fn stderr(&self, _: &str) {}
}
