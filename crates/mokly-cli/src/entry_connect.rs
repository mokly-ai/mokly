//! Compose the platform services for the Connect command.

use std::process::ExitCode;
use std::sync::Arc;

use mokly_cli::codes::Code;
use mokly_cli::grammar::Connect;
use mokly_cli::output::Style;
use mokly_cli::redaction::Redactor;

#[cfg(unix)]
use {
    mokly_catalogue::config::{ConfigLoader, Loader},
    mokly_catalogue::working_tree::WorkingTree,
    mokly_cli::build::BuildError,
    mokly_cli::build_output::failure_diagnostics,
    mokly_cli::connect::backoff::{RandomJitter, TokioPause},
    mokly_cli::connect::checkout::{CheckoutError, CheckoutReader, GitCheckout},
    mokly_cli::connect::exchange::HttpExchange,
    mokly_cli::connect::lines::{Output, Reporter},
    mokly_cli::connect::origin::LoopbackOrigin,
    mokly_cli::connect::platform::platform,
    mokly_cli::connect::run::{ConnectRun, Prepared, Services},
    mokly_cli::connect::runner::mcp::SystemMcpFile,
    mokly_cli::connect::runner::settings::{ClaudeLookup, PathClaude, RunnerInputs},
    mokly_cli::connect::runner::supervisor::ComposedRunner,
    mokly_cli::connect::serve::launch::SystemLauncher,
    mokly_cli::connect::serve::report::PlainReport,
    mokly_cli::connect::serve::select::{SelectedCli, SystemProbe},
    mokly_cli::connect::settings::{Settings, SystemHostName},
    mokly_cli::connect::state::{self, MachineIds, StateFolder},
    mokly_cli::connect::stop::Stop,
    mokly_cli::connect::warnings::{WarningLayer, WarningSink},
    mokly_cli::output::warning_line,
    mokly_cli::version::VERSION,
    mokly_git::{control, system::SystemRunner},
    mokly_link::machine::LinkMachine,
    mokly_link::wire::CliVersion,
    mokly_link::wire::exchange::Platform,
    mokly_link::wire::status::ServeSource,
    mokly_platform::processes::{ProcessGroups, SystemProcessGroups},
    std::{env, path::Path, time::Duration},
    tokio::signal::unix::{Signal, SignalKind, signal},
    tokio_util::task::AbortOnDropHandle,
    tracing_subscriber::{Registry, layer::SubscriberExt},
};

#[cfg(unix)]
use crate::entry::take_connect_endpoint;
use crate::terminal::Terminal;

#[cfg(not(unix))]
/// Refuse Connect on platforms that cannot run the link.
pub(super) fn run(
    _: &Connect,
    _: Option<&str>,
    style: &Style,
    redactor: &Redactor,
    terminal: Arc<dyn Terminal>,
) -> ExitCode {
    unsupported(style, redactor, terminal.as_ref())
}

#[cfg(unix)]
/// Start Connect with the system services and signal handlers.
pub(super) fn run(
    options: &Connect,
    code_from_env: Option<&str>,
    style: &Style,
    redactor: &Redactor,
    terminal: Arc<dyn Terminal>,
) -> ExitCode {
    let endpoint = take_connect_endpoint();
    let Some(platform) = platform(env::consts::OS) else {
        return unsupported(style, redactor, terminal.as_ref());
    };
    let groups: Arc<dyn ProcessGroups> = Arc::new(SystemProcessGroups);
    let checkout_reader: Arc<dyn CheckoutReader> = Arc::new(GitCheckout {
        runner: Arc::new(SystemRunner {
            clock: Arc::new(control::SystemClock::default()),
            cancellation: Arc::new(control::Token::default()),
            groups: groups.clone(),
        }),
    });
    let output: Arc<dyn Output> = Arc::new(TerminalOutput(terminal));
    let warnings = WarningSink::new(Arc::new(Reporter::new(
        output.clone(),
        style.clone(),
        redactor.clone(),
    )));
    let _ = tracing::subscriber::set_global_default(
        Registry::default().with(WarningLayer::new(warnings.clone())),
    );
    let settings = match Settings::new(options, endpoint.as_deref(), code_from_env, &SystemHostName)
    {
        Ok(settings) => settings,
        Err(failure) => {
            output.stderr(&style.failure(&failure, redactor));
            return ExitCode::FAILURE;
        }
    };
    let Some(prepared) = prepare(
        options,
        settings,
        platform,
        checkout_reader.as_ref(),
        style,
        redactor,
        output.as_ref(),
    ) else {
        return ExitCode::FAILURE;
    };
    let Ok(runtime) = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
    else {
        output.stderr(&style.error(
            Code::ServerFailed,
            "The Connect runtime could not start.",
            redactor,
        ));
        return ExitCode::FAILURE;
    };
    let Ok(exchange) = HttpExchange::new(Duration::from_secs(30)) else {
        output.stderr(&style.error(
            Code::ServerFailed,
            "The Connect HTTP client could not start.",
            redactor,
        ));
        return ExitCode::FAILURE;
    };
    let command: &dyn ConnectRun = &Services {
        exchange: &exchange,
        machine: &LinkMachine,
        origin: &LoopbackOrigin,
        launcher: &SystemLauncher {
            groups: groups.clone(),
            report: Arc::new(PlainReport),
        },
        probe: &SystemProbe { groups },
        runner: &ComposedRunner,
        mcp: &SystemMcpFile,
        checkout_reader,
        link_pause: &TokioPause,
        serve_pause: &TokioPause,
        runner_pause: &TokioPause,
        jitter: &RandomJitter,
        warnings,
    };
    let exit = runtime.block_on(async {
        let (Ok(interrupt), Ok(terminate)) = (
            signal(SignalKind::interrupt()),
            signal(SignalKind::terminate()),
        ) else {
            output.stderr(&style.error(
                Code::ServerFailed,
                "Connect could not handle terminal signals.",
                redactor,
            ));
            return ExitCode::FAILURE;
        };
        let stop = Stop::default();
        let _signals =
            AbortOnDropHandle::new(tokio::spawn(listen(interrupt, terminate, stop.clone())));
        ExitCode::from(command.run(&prepared, style, redactor, output, &stop).await)
    });
    runtime.shutdown_timeout(Duration::from_secs(1));
    exit
}

#[cfg(unix)]
fn prepare(
    options: &Connect,
    settings: Settings,
    platform: Platform,
    reader: &dyn CheckoutReader,
    style: &Style,
    redactor: &Redactor,
    output: &dyn Output,
) -> Option<Prepared> {
    let Ok(cwd) = env::current_dir() else {
        output.stderr(&style.error(Code::GitFailed, CheckoutError::WorkTree.detail(), redactor));
        return None;
    };
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = match loader.load(&cwd, options.config.as_deref()) {
        Ok(config) => config,
        Err(source) => {
            output.stderr(&failure_diagnostics(
                style,
                &BuildError::Catalogue { source },
                redactor,
            ));
            return None;
        }
    };
    let checkout = match reader.read(&config.file) {
        Ok(checkout) => checkout,
        Err(error) => {
            output.stderr(&style.error(Code::GitFailed, error.detail(), redactor));
            return None;
        }
    };
    let ids: &dyn MachineIds = &StateFolder {
        path: state::location(
            platform,
            env::var_os("XDG_STATE_HOME").as_deref().map(Path::new),
            env::var_os("HOME").as_deref().map(Path::new),
        ),
    };
    let machine_id = match ids.load() {
        Ok(id) => id,
        Err(_) => {
            let detail = redactor
                .safe("Connect could not use the machine ID file. This run uses a temporary ID.");
            output.stderr(&warning_line(style, &detail, false));
            state::random_id()
        }
    };
    let checkout_id = state::checkout_id(&machine_id, &checkout.root, &checkout.config_path);
    let (Ok(executable), Ok(version)) = (env::current_exe(), CliVersion::new(VERSION)) else {
        output.stderr(&style.error(
            Code::ServerFailed,
            "Connect could not locate the bundled CLI and its version.",
            redactor,
        ));
        return None;
    };
    let bundled = SelectedCli {
        executable,
        version,
        source: ServeSource::Bundled,
    };
    let lookup: &dyn ClaudeLookup = &PathClaude;
    let claude = env::var_os("PATH")
        .as_deref()
        .and_then(|path| lookup.find(path));
    let runner = match RunnerInputs::new(claude) {
        Ok(inputs) => Some(inputs),
        Err(error) => {
            let detail = redactor.safe(&format!(
                "Connect could not prepare the agent runner files: {error}."
            ));
            output.stderr(&warning_line(style, &detail, false));
            None
        }
    };
    Some(Prepared {
        settings,
        checkout,
        platform,
        bundled,
        checkout_id,
        runner,
    })
}

#[cfg(unix)]
async fn listen(mut interrupt: Signal, mut terminate: Signal, stop: Stop) {
    for first in [true, false] {
        tokio::select! {
            _ = interrupt.recv() => {}
            _ = terminate.recv() => {}
        }
        if first {
            stop.request();
        } else {
            stop.force();
        }
    }
}

fn unsupported(style: &Style, redactor: &Redactor, terminal: &dyn Terminal) -> ExitCode {
    terminal.stderr(&style.error(
        Code::ConnectUnsupportedPlatform,
        "mokly connect runs on Linux and macOS only.",
        redactor,
    ));
    ExitCode::FAILURE
}

#[cfg(unix)]
struct TerminalOutput(Arc<dyn Terminal>);

#[cfg(unix)]
impl Output for TerminalOutput {
    fn stdout(&self, text: &str) {
        self.0.stdout(text);
    }

    fn stderr(&self, text: &str) {
        self.0.stderr(text);
    }
}
