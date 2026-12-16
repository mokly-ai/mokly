//! Inject controllable serve, retry, Git, and output boundaries into Connect.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use mokly_cli::connect::backoff::{Jitter, Pause};
use mokly_cli::connect::checkout::{
    BranchValue, Checkout, CheckoutError, CheckoutReader, LocalCheckout,
};
use mokly_cli::connect::exchange::HttpExchange;
use mokly_cli::connect::lines::{Output, Reporter};
use mokly_cli::connect::origin::{LoopbackOrigin, OriginBinder};
use mokly_cli::connect::run::{ConnectRun, Prepared, Services};
use mokly_cli::connect::runner::mcp::SystemMcpFile;
use mokly_cli::connect::runner::settings::RunnerInputs;
use mokly_cli::connect::runner::supervisor::EmbeddedRunner;
use mokly_cli::connect::serve::select::{CliProbe, SelectedCli};
use mokly_cli::connect::settings;
use mokly_cli::connect::stop::Stop;
use mokly_cli::connect::warnings::WarningSink;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_link::machine::LinkMachine;
use mokly_link::wire::exchange::{ConnectCode, ExchangeEndpoint, Platform};
use mokly_link::wire::status::ServeSource;
use mokly_link::wire::{Branch, CliVersion};
use mokly_model::output::repository::Repository;
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use tokio::sync::{mpsc, oneshot};
use tokio_util::task::AbortOnDropHandle;

use super::host::CODE;
use super::serve_double::{Launch, Started};

pub(super) fn prepared(endpoint: &str) -> Prepared {
    let checkout_id = "0123456789abcdef";
    Prepared {
        settings: settings::Settings {
            endpoint: ExchangeEndpoint::new(endpoint).unwrap(),
            code: ConnectCode::new(CODE).unwrap(),
            label: "build-box".into(),
        },
        checkout: Checkout {
            local: LocalCheckout {
                root: "/fixture".into(),
                config: "/fixture/tools/mokly.config.json".into(),
                branch: BranchValue::Named(Branch::new("main").unwrap()),
                head_file: "/fixture/.git/HEAD".into(),
                head_contents: Some(b"ref: refs/heads/main\n".to_vec()),
            },
            config_path: "tools/mokly.config.json".into(),
            repository: Repository {
                host: "git.example".into(),
                owner: "test/group".into(),
                name: "site".into(),
            },
            head_sha: "0123456789abcdef0123456789abcdef01234567".into(),
        },
        platform: Platform::Linux,
        bundled: SelectedCli {
            executable: "/binary/mokly".into(),
            version: CliVersion::new("1.2.3").unwrap(),
            source: ServeSource::Bundled,
        },
        checkout_id: checkout_id.into(),
        runner: Some(RunnerInputs::new(None).unwrap()),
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
    fn stdout(&self, line: &SafeText) {
        self.messages
            .lock()
            .unwrap()
            .push((false, line.to_string()));
    }
    fn stderr(&self, line: &SafeText) {
        self.messages.lock().unwrap().push((true, line.to_string()));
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

/// Start retry delays at their minimum.
pub(super) struct LowJitter;

impl Jitter for LowJitter {
    fn nanos(&self, _: u64) -> u64 {
        0
    }
}

/// Select the bundled CLI without checking the checkout.
pub(super) struct NoCheckoutCli;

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

pub(super) struct Running {
    pub(super) stop: Stop,
    pub(super) starts: mpsc::UnboundedReceiver<Started>,
    pub(super) pauses: mpsc::UnboundedReceiver<ServePause>,
    pub(super) runner_pauses: mpsc::UnboundedReceiver<ServePause>,
    pub(super) branch_pauses: mpsc::UnboundedReceiver<ServePause>,
    pub(super) output: Arc<Recorded>,
    pub(super) waiting: Arc<Mutex<Vec<Duration>>>,
    pub(super) branch: Arc<BranchSource>,
    pub(super) task: AbortOnDropHandle<u8>,
}

impl Running {
    pub(super) fn start(prepared: Prepared) -> Self {
        Self::start_with_origin(prepared, Arc::new(LoopbackOrigin))
    }

    pub(super) fn start_with_origin(prepared: Prepared, origin: Arc<dyn OriginBinder>) -> Self {
        Self::start_with(prepared, origin, Arc::new(IdleRunner))
    }

    pub(super) fn start_with_runner(prepared: Prepared, runner: Arc<dyn EmbeddedRunner>) -> Self {
        Self::start_with(prepared, Arc::new(LoopbackOrigin), runner)
    }

    fn start_with(
        prepared: Prepared,
        origin: Arc<dyn OriginBinder>,
        runner: Arc<dyn EmbeddedRunner>,
    ) -> Self {
        let (launcher, starts) = mpsc::unbounded_channel();
        let (serve_pause, pauses) = mpsc::unbounded_channel();
        let (runner_pause, runner_pauses) = mpsc::unbounded_channel();
        let (branch_pause, branch_pauses) = mpsc::unbounded_channel();
        let waiting = Arc::new(Mutex::new(Vec::new()));
        let link_pause = Immediate(waiting.clone());
        let branch = Arc::new(BranchSource(Mutex::new((
            prepared.checkout.local.head_contents.clone().unwrap(),
            prepared.checkout.local.branch.clone(),
        ))));
        let checkout_reader = branch.clone();
        let output = Arc::new(Recorded::default());
        let copied_output = output.clone();
        let stop = Stop::default();
        let copied_stop = stop.clone();
        let task = tokio::spawn(async move {
            let style = Style {
                mode: Mode::Plain,
                color: false,
                ascii: true,
                columns: 80,
            };
            let redactor = Redactor::default();
            let command: &dyn ConnectRun = &Services {
                exchange: &HttpExchange::new(Duration::from_secs(10)).unwrap(),
                machine: &LinkMachine,
                origin: origin.as_ref(),
                launcher: &Launch(launcher),
                probe: &NoCheckoutCli,
                runner: runner.as_ref(),
                mcp: &SystemMcpFile,
                checkout_reader,
                link_pause: &link_pause,
                serve_pause: &ControlledPause(serve_pause),
                runner_pause: &ControlledPause(runner_pause),
                branch_pause: &ControlledPause(branch_pause),
                jitter: &LowJitter,
                warnings: WarningSink::new(Arc::new(Reporter::new(
                    copied_output.clone(),
                    style.clone(),
                    redactor.clone(),
                ))),
            };
            command
                .run(&prepared, &style, &redactor, copied_output, &copied_stop)
                .await
        });
        Self {
            stop,
            starts,
            pauses,
            runner_pauses,
            branch_pauses,
            output,
            waiting,
            branch,
            task: AbortOnDropHandle::new(task),
        }
    }
}

/// Wait for shutdown without starting an agent.
pub(super) struct IdleRunner;

#[async_trait]
impl EmbeddedRunner for IdleRunner {
    async fn run(
        &self,
        _: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        shutdown.await;
        Ok(())
    }

    async fn force_stop_agents(&self) {}

    async fn force_stop_agents_for_restart(&self) {}
}
