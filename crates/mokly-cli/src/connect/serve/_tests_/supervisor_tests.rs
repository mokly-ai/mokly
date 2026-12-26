//! Drive serve crashes and ready time through a fake process.

use std::io;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use async_trait::async_trait;
use futures_util::poll;
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState};
use mokly_model::host_origin::HostOrigin;
use mokly_model::output::repository::Repository;
use tokio::sync::{Semaphore, mpsc};
use tokio::time::advance;
use tokio_util::sync::CancellationToken;
use unimock::{MockFn, Unimock, matching};

use crate::connect::backoff::Pause;
use crate::connect::checkout::{BranchValue, Checkout};
use crate::connect::lines::{Output, Reporter};
use crate::connect::serve::launch::{
    LaunchError, ServeEvent, ServeLauncher, ServeLauncherMock, ServeProcess,
};
use crate::connect::serve::select::{CliProbeMock, SelectedCli};
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::{ServeAddress, Supervisor};

#[tokio::test(start_paused = true)]
async fn connect_supervisor_caps_crash_delays_and_resets_after_healthy_ready_time() {
    let launcher = FakeLauncher::default();
    let probe = no_checkout_cli();
    let pause = Waiting::new();
    let output = Arc::new(Capture::default());
    let reporter = plain_reporter(output.clone());
    let address = ServeAddress::default();
    let supervisor = Supervisor {
        launcher: &launcher,
        probe: &probe,
        bundled: &bundled(),
        pause: &pause,
        checkout: &checkout(),
        host_origin: &host_origin(),
        publish: &|_| {},
        address: &address,
        reporter: &reporter,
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
        vec![Observed::Stdout("Mokly connect serve: bundled 1.2.3\n".into()); 9]
    );
}

#[tokio::test]
async fn connect_supervisor_warns_before_publishing_failed_serve_retry() {
    let launcher = Unimock::new(
        ServeLauncherMock::start
            .each_call(matching!((_, _, origin, _) if origin.as_str() == "https://host.example"))
            .answers(&|_, _, _, _, _| {
                Err(LaunchError::Spawn(io::Error::from_raw_os_error(
                    libc::ENOENT,
                )))
            }),
    );
    let pause = Waiting::new();
    let output = Arc::new(Capture::default());
    let reporter = plain_reporter(output.clone());
    let supervisor = Supervisor {
        launcher: &launcher,
        probe: &no_checkout_cli(),
        bundled: &bundled(),
        pause: &pause,
        checkout: &checkout(),
        host_origin: &host_origin(),
        publish: &|state| output.0.lock().unwrap().push(Observed::Status(state)),
        address: &ServeAddress::default(),
        reporter: &reporter,
    };
    let stop = CancellationToken::new();
    let mut run = pin!(supervisor.run(&stop));
    for (seconds, warning) in [
        (
            1,
            "! Serve could not start: No such file or directory (os error 2). Retrying in 1 s.\n",
        ),
        (
            2,
            "! Serve could not start: No such file or directory (os error 2). Retrying in 2 s.\n",
        ),
    ] {
        if seconds == 2 {
            pause.release.add_permits(1);
        }
        assert_eq!(poll!(&mut run), Poll::Pending);
        assert_eq!(
            std::mem::take(&mut *output.0.lock().unwrap()),
            [
                Observed::Status(ServeState::Starting),
                Observed::Stderr(warning.into()),
                Observed::Status(ServeState::Stopped {
                    retry_in_seconds: seconds
                }),
            ]
        );
        assert_eq!(
            pause.durations.lock().unwrap().pop(),
            Some(Duration::from_secs(seconds))
        );
    }
    stop.cancel();
    assert_eq!(poll!(&mut run), Poll::Ready(()));
}

pub(super) fn host_origin() -> HostOrigin {
    "https://host.example".parse().unwrap()
}

fn no_checkout_cli() -> Unimock {
    Unimock::new(
        CliProbeMock::candidate
            .each_call(matching!(_, _))
            .returns(None::<PathBuf>),
    )
}

pub(super) fn plain_reporter(output: Arc<dyn Output>) -> Arc<Reporter> {
    Arc::new(Reporter::new(
        output,
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default(),
    ))
}

pub(super) fn bundled() -> SelectedCli {
    SelectedCli {
        executable: "/binary/mokly".into(),
        source: ServeSource::Bundled,
        version: CliVersion::new("1.2.3").unwrap(),
    }
}

pub(super) fn checkout() -> Checkout {
    Checkout {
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
    }
}

#[derive(Default)]
pub(super) struct FakeLauncher {
    current: Mutex<Option<mpsc::UnboundedSender<ServeEvent>>>,
    pub(super) terminated: std::sync::Arc<AtomicUsize>,
}

impl FakeLauncher {
    pub(super) fn event(&self, event: ServeEvent) {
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
        _: &HostOrigin,
        _: Arc<Reporter>,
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

pub(super) struct Waiting {
    pub(super) durations: Mutex<Vec<Duration>>,
    release: Semaphore,
}

impl Waiting {
    pub(super) fn new() -> Self {
        Self {
            durations: Mutex::new(Vec::new()),
            release: Semaphore::new(0),
        }
    }
}

#[async_trait]
impl Pause for Waiting {
    async fn wait(&self, delay: Duration) {
        self.durations.lock().unwrap().push(delay);
        self.release.acquire().await.unwrap().forget();
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) enum Observed {
    Stdout(String),
    Stderr(String),
    Status(ServeState),
}

#[derive(Default)]
pub(super) struct Capture(pub(super) Mutex<Vec<Observed>>);

impl Output for Capture {
    fn stdout(&self, text: &SafeText) {
        self.0
            .lock()
            .unwrap()
            .push(Observed::Stdout(text.to_string()));
    }

    fn stderr(&self, text: &SafeText) {
        self.0
            .lock()
            .unwrap()
            .push(Observed::Stderr(text.to_string()));
    }
}
