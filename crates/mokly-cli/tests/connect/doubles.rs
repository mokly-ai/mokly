//! Inject controllable serve, retry, Git, and output boundaries into Connect.

use std::io;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use mokly_cli::connect::backoff::{Jitter, Pause};
use mokly_cli::connect::checkout::{BranchValue, Checkout, CheckoutError, CheckoutReader};
use mokly_cli::connect::exchange::HttpExchange;
use mokly_cli::connect::lines::{Output, Reporter};
use mokly_cli::connect::run::{ConnectRun, Prepared, Services};
use mokly_cli::connect::serve::launch::{LaunchError, ServeEvent, ServeLauncher, ServeProcess};
use mokly_cli::connect::serve::select::{CliProbe, SelectedCli};
use mokly_cli::connect::settings::Settings;
use mokly_cli::connect::stop::Stop;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_link::machine::LinkMachine;
use mokly_link::wire::exchange::{ConnectCode, ExchangeEndpoint, Platform};
use mokly_link::wire::status::ServeSource;
use mokly_link::wire::{Branch, CliVersion};
use mokly_model::output::repository::Repository;
use tokio::sync::{mpsc, oneshot};
use tokio_util::task::AbortOnDropHandle;

use super::host::CODE;

pub(super) fn prepared(endpoint: &str) -> Prepared {
    Prepared {
        settings: Settings {
            endpoint: ExchangeEndpoint::new(endpoint).unwrap(),
            code: ConnectCode::new(CODE).unwrap(),
            label: "build-box".into(),
        },
        checkout: Checkout {
            root: "/fixture".into(),
            config: "/fixture/tools/mokly.config.json".into(),
            config_path: "tools/mokly.config.json".into(),
            repository: Repository {
                host: "git.example".into(),
                owner: "test/group".into(),
                name: "site".into(),
            },
            head_sha: "0123456789abcdef0123456789abcdef01234567".into(),
            branch: BranchValue::Named(Branch::new("main").unwrap()),
            head_file: "/fixture/.git/HEAD".into(),
            head_contents: Some(b"ref: refs/heads/main\n".to_vec()),
        },
        platform: Platform::Linux,
        bundled: SelectedCli {
            executable: "/binary/mokly".into(),
            version: CliVersion::new("1.2.3").unwrap(),
            source: ServeSource::Bundled,
        },
        checkout_id: "0123456789abcdef".into(),
    }
}

#[derive(Default)]
pub(super) struct Recorded {
    messages: Mutex<Vec<(bool, String)>>,
}

impl Recorded {
    pub(super) fn lines(&self, error: bool) -> Vec<String> {
        self.messages
            .lock()
            .unwrap()
            .iter()
            .filter(|(stderr, _)| *stderr == error)
            .map(|(_, text)| text.clone())
            .collect()
    }
}

impl Output for Recorded {
    fn stdout(&self, line: &str) {
        self.messages.lock().unwrap().push((false, line.into()));
    }
    fn stderr(&self, line: &str) {
        self.messages.lock().unwrap().push((true, line.into()));
    }
}

struct Immediate(Arc<Mutex<Vec<Duration>>>);

#[async_trait]
impl Pause for Immediate {
    async fn wait(&self, delay: Duration) {
        self.0.lock().unwrap().push(delay);
    }
}

struct ControlledPause(mpsc::UnboundedSender<ServePause>);

#[async_trait]
impl Pause for ControlledPause {
    async fn wait(&self, duration: Duration) {
        let (release, running) = oneshot::channel();
        let _ = self.0.send(ServePause { duration, release });
        let _ = running.await;
    }
}

pub(super) struct ServePause {
    pub(super) duration: Duration,
    pub(super) release: oneshot::Sender<()>,
}

struct LowJitter;

impl Jitter for LowJitter {
    fn nanos(&self, _: u64) -> u64 {
        0
    }
}

struct NoCheckoutCli;

#[async_trait]
impl CliProbe for NoCheckoutCli {
    fn candidate(&self, _: &Path, _: &Path) -> Option<PathBuf> {
        None
    }

    async fn compatible(&self, _: &Path, _: &Path, _: Arc<Reporter>) -> Option<CliVersion> {
        None
    }
}

pub(super) struct BranchSource(pub(super) Mutex<(Vec<u8>, BranchValue)>);

impl CheckoutReader for BranchSource {
    fn read(&self, _: &Path) -> Result<Checkout, CheckoutError> {
        Err(CheckoutError::WorkTree)
    }

    fn head(&self, _: &Path) -> io::Result<Vec<u8>> {
        Ok(self.0.lock().unwrap().0.clone())
    }

    fn branch(&self, _: &Path) -> Result<BranchValue, CheckoutError> {
        Ok(self.0.lock().unwrap().1.clone())
    }
}

struct Launch(mpsc::UnboundedSender<Started>);

impl ServeLauncher for Launch {
    fn start(
        &self,
        _: &SelectedCli,
        _: &Path,
        _: Arc<Reporter>,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let (events, receiver) = mpsc::unbounded_channel();
        let (stopping, stopped) = oneshot::channel();
        let (release, done) = oneshot::channel();
        self.0
            .send(Started {
                events,
                stopped,
                release,
            })
            .unwrap_or_else(|_| panic!("observe serve start"));
        Ok(Box::new(FakeServe {
            events: receiver,
            stopping,
            done,
        }))
    }
}

pub(super) struct Started {
    events: mpsc::UnboundedSender<ServeEvent>,
    pub(super) stopped: oneshot::Receiver<()>,
    pub(super) release: oneshot::Sender<()>,
}

impl Started {
    pub(super) fn ready(&self, address: SocketAddr) {
        self.events.send(ServeEvent::Ready(address)).unwrap();
    }

    pub(super) fn crash(&self) {
        self.events.send(ServeEvent::Exited).unwrap();
    }

    pub(super) async fn finish(self) {
        self.stopped.await.unwrap();
        self.release.send(()).unwrap();
    }
}

struct FakeServe {
    events: mpsc::UnboundedReceiver<ServeEvent>,
    stopping: oneshot::Sender<()>,
    done: oneshot::Receiver<()>,
}

#[async_trait]
impl ServeProcess for FakeServe {
    async fn event(&mut self) -> ServeEvent {
        self.events.recv().await.unwrap_or(ServeEvent::Exited)
    }

    async fn stop(self: Box<Self>) {
        let _ = self.stopping.send(());
        let _ = self.done.await;
    }
}

pub(super) struct Running {
    pub(super) stop: Stop,
    pub(super) starts: mpsc::UnboundedReceiver<Started>,
    pub(super) pauses: mpsc::UnboundedReceiver<ServePause>,
    pub(super) output: Arc<Recorded>,
    pub(super) waiting: Arc<Mutex<Vec<Duration>>>,
    pub(super) branch: Arc<BranchSource>,
    pub(super) task: AbortOnDropHandle<u8>,
}

impl Running {
    pub(super) fn start(prepared: Prepared) -> Self {
        let (launcher, starts) = mpsc::unbounded_channel();
        let (serve_pause, pauses) = mpsc::unbounded_channel();
        let waiting = Arc::new(Mutex::new(Vec::new()));
        let link_pause = Immediate(waiting.clone());
        let branch = Arc::new(BranchSource(Mutex::new((
            prepared.checkout.head_contents.clone().unwrap(),
            prepared.checkout.branch.clone(),
        ))));
        let checkout_reader = branch.clone();
        let output = Arc::new(Recorded::default());
        let copied_output = output.clone();
        let stop = Stop::default();
        let copied_stop = stop.clone();
        let task = tokio::spawn(async move {
            let command: &dyn ConnectRun = &Services {
                exchange: &HttpExchange::new(Duration::from_secs(10)).unwrap(),
                machine: &LinkMachine,
                launcher: &Launch(launcher),
                probe: &NoCheckoutCli,
                checkout_reader,
                link_pause: &link_pause,
                serve_pause: &ControlledPause(serve_pause),
                jitter: &LowJitter,
            };
            command
                .run(
                    &prepared,
                    &Style {
                        mode: Mode::Plain,
                        color: false,
                        ascii: true,
                        columns: 80,
                    },
                    &Redactor::default(),
                    copied_output,
                    &copied_stop,
                )
                .await
        });
        Self {
            stop,
            starts,
            pauses,
            output,
            waiting,
            branch,
            task: AbortOnDropHandle::new(task),
        }
    }
}
