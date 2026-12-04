//! Compose the platform services for the Connect command.

use std::process::ExitCode;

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
    mokly_cli::connect::lines::Output,
    mokly_cli::connect::platform::platform,
    mokly_cli::connect::run::{ConnectRun, Prepared, Services},
    mokly_cli::connect::serve::launch::SystemLauncher,
    mokly_cli::connect::serve::report::PlainReport,
    mokly_cli::connect::serve::select::{SelectedCli, SystemProbe},
    mokly_cli::connect::settings::{Settings, SystemHostName},
    mokly_cli::connect::state::{self, MachineIds, StateFolder},
    mokly_cli::connect::stop::Stop,
    mokly_cli::output::warning_line,
    mokly_cli::version::VERSION,
    mokly_git::{control, system::SystemRunner},
    mokly_link::machine::LinkMachine,
    mokly_link::wire::CliVersion,
    mokly_link::wire::exchange::Platform,
    mokly_link::wire::status::ServeSource,
    mokly_platform::processes::{ProcessGroups, SystemProcessGroups},
    std::{env, path::Path, sync::Arc, time::Duration},
    tokio::signal::unix::{Signal, SignalKind, signal},
    tokio_util::task::AbortOnDropHandle,
};

use crate::terminal::Terminal;

#[cfg(not(unix))]
pub(super) fn run(
    _: &Connect,
    _: Option<&str>,
    style: &Style,
    redactor: &Redactor,
    terminal: &dyn Terminal,
) -> ExitCode {
    unsupported(style, redactor, terminal)
}

#[cfg(unix)]
pub(super) fn run(
    options: &Connect,
    code_from_env: Option<&str>,
    style: &Style,
    redactor: &Redactor,
    terminal: &dyn Terminal,
) -> ExitCode {
    let Some(platform) = platform(env::consts::OS) else {
        return unsupported(style, redactor, terminal);
    };
    let groups: Arc<dyn ProcessGroups> = Arc::new(SystemProcessGroups);
    let checkout_reader: Arc<dyn CheckoutReader> = Arc::new(GitCheckout {
        runner: Arc::new(SystemRunner {
            clock: Arc::new(control::SystemClock::default()),
            cancellation: Arc::new(control::Token::default()),
            groups: groups.clone(),
        }),
    });
    let output = TerminalOutput(terminal);
    let Some(prepared) = prepare(
        options,
        code_from_env,
        platform,
        checkout_reader.as_ref(),
        style,
        redactor,
        &output,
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
        launcher: &SystemLauncher {
            groups: groups.clone(),
            report: Arc::new(PlainReport),
        },
        probe: &SystemProbe { groups },
        checkout_reader,
        link_pause: &TokioPause,
        serve_pause: &TokioPause,
        jitter: &RandomJitter,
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
        ExitCode::from(
            command
                .run(&prepared, style, redactor, &output, &stop)
                .await,
        )
    });
    runtime.shutdown_background();
    exit
}

#[cfg(unix)]
fn prepare(
    options: &Connect,
    code_from_env: Option<&str>,
    platform: Platform,
    reader: &dyn CheckoutReader,
    style: &Style,
    redactor: &Redactor,
    output: &dyn Output,
) -> Option<Prepared> {
    let settings = match Settings::new(
        options,
        env::var("MOKLY_ENDPOINT").ok().as_deref(),
        code_from_env,
        &SystemHostName,
    ) {
        Ok(settings) => settings,
        Err(failure) => {
            output.stderr(&style.failure(&failure, redactor));
            return None;
        }
    };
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
    Some(Prepared {
        settings,
        checkout,
        platform,
        bundled,
        checkout_id,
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
struct TerminalOutput<'a>(&'a dyn Terminal);

#[cfg(unix)]
impl Output for TerminalOutput<'_> {
    fn stdout(&self, text: &str) {
        self.0.stdout(text);
    }

    fn stderr(&self, text: &str) {
        self.0.stderr(text);
    }
}
