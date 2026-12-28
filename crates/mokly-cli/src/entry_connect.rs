//! Compose the platform services for the Connect command.

use std::process::ExitCode;
use std::sync::Arc;
#[cfg(unix)]
use std::{
    env,
    path::{Path, PathBuf},
    time::Duration,
};

use mokly_cli::codes::Code;
use mokly_cli::grammar::Connect;
use mokly_cli::output::Style;
use mokly_cli::redaction::Redactor;
use mokly_model::fixed;

#[cfg(unix)]
use {
    mokly_catalogue::config::{ConfigLoader, Loader},
    mokly_catalogue::working_tree::WorkingTree,
    mokly_cli::build::BuildError,
    mokly_cli::build_output::failure_diagnostics,
    mokly_cli::connect::backoff::{RandomJitter, TokioPause},
    mokly_cli::connect::checkout::{CheckoutError, CheckoutReader, GitCheckout},
    mokly_cli::connect::exchange::HttpExchange,
    mokly_cli::connect::lifecycle::{CommandLifecycle, Lifecycle},
    mokly_cli::connect::lines::{Output, Reporter},
    mokly_cli::connect::origin::LoopbackOrigin,
    mokly_cli::connect::own_warnings::ConnectWarning,
    mokly_cli::connect::platform::platform,
    mokly_cli::connect::run::{Prepared, Services},
    mokly_cli::connect::runner::gh_wrapper::{GhWrapper, SystemGhWrapper},
    mokly_cli::connect::runner::mcp::SystemMcpFile,
    mokly_cli::connect::runner::settings::{ClaudeLookup, PathClaude, RunnerInputs},
    mokly_cli::connect::runner::supervisor::ComposedRunner,
    mokly_cli::connect::serve::launch::SystemLauncher,
    mokly_cli::connect::serve::select::{
        INSTALL_DONE_VARIABLE, SelectedCli, SystemProbe, WAIT_FOR_INSTALL_VARIABLE,
        candidate_folders,
    },
    mokly_cli::connect::settings::{Settings, SystemHostName},
    mokly_cli::connect::signals::SystemSignals,
    mokly_cli::connect::state::{self, MachineIds, StateFolder},
    mokly_cli::connect::warnings::WarningSink,
    mokly_cli::redaction::SafeText,
    mokly_cli::version::VERSION,
    mokly_cli::warnings::WarningLayer,
    mokly_git::{control, system::SystemRunner},
    mokly_link::machine::LinkMachine,
    mokly_link::wire::CliVersion,
    mokly_link::wire::exchange::Platform,
    mokly_link::wire::status::ServeSource,
    mokly_platform::processes::{ProcessGroups, SystemProcessGroups},
    mokly_sidecar::process_clock::SystemClock,
    tracing_subscriber::{Registry, layer::SubscriberExt},
};

#[cfg(unix)]
use crate::entry::prepare_connect_environment;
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
    let endpoint = prepare_connect_environment();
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
        Registry::default().with(WarningLayer::new(Arc::new(warnings.clone()))),
    );
    let settings = match Settings::new(options, endpoint.as_deref(), code_from_env, &SystemHostName)
    {
        Ok(settings) => settings,
        Err(failure) => {
            output.stderr(&style.failure(&failure, redactor));
            return ExitCode::FAILURE;
        }
    };
    let Ok(exchange) = HttpExchange::new(Duration::from_secs(30)) else {
        output.stderr(&style.error(
            Code::ServerFailed,
            fixed!("The Connect HTTP client could not start."),
            redactor,
        ));
        return ExitCode::FAILURE;
    };
    let Some((prepared, package_root_folders)) = prepare(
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
    let command = Services {
        exchange: &exchange,
        machine: &LinkMachine,
        origin: &LoopbackOrigin,
        launcher: &SystemLauncher::new(groups.clone()),
        probe: &SystemProbe {
            groups,
            folders: candidate_folders(&prepared.checkout, package_root_folders),
            install_done: env::var_os(INSTALL_DONE_VARIABLE).map(PathBuf::from),
            wait_for_install: env::var_os(WAIT_FOR_INSTALL_VARIABLE)
                .is_some_and(|value| value == "1"),
        },
        runner: &ComposedRunner::default(),
        mcp: &SystemMcpFile,
        checkout_reader,
        link_pause: &TokioPause,
        serve_pause: &TokioPause,
        runner_pause: &TokioPause,
        branch_pause: &TokioPause,
        jitter: &RandomJitter,
        warnings: warnings.clone(),
    };
    let lifecycle: &dyn Lifecycle = &CommandLifecycle {
        command: &command,
        signals: &SystemSignals::new(Arc::new(SystemClock::new())),
        warnings,
    };
    ExitCode::from(lifecycle.run(prepared, style, redactor, output))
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
) -> Option<(Prepared, Vec<PathBuf>)> {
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
            output.stderr(&ConnectWarning::MachineIdUnusable.line(style, redactor));
            state::random_id()
        }
    };
    let checkout_id = state::checkout_id(&machine_id, &checkout.root, &checkout.config_path);
    let (Ok(executable), Ok(version)) = (env::current_exe(), CliVersion::new(VERSION)) else {
        output.stderr(&style.error(
            Code::ServerFailed,
            fixed!("Connect could not locate the bundled CLI and its version."),
            redactor,
        ));
        return None;
    };
    let bundled = SelectedCli {
        executable,
        version,
        source: ServeSource::Bundled,
    };
    let path = env::var_os("PATH");
    let lookup: &dyn ClaudeLookup = &PathClaude;
    let claude = path.as_deref().and_then(|path| lookup.find(path));
    let runner = match RunnerInputs::new(claude, &checkout.root, &bundled.executable) {
        Ok(mut inputs) => {
            let wrapper: &dyn GhWrapper = &SystemGhWrapper;
            if let Some(path) = &path
                && let Err(error) = inputs.wrap_gh(wrapper, path)
            {
                let warning = ConnectWarning::GhHelperPrepareFailed(&error);
                output.stderr(&warning.line(style, redactor));
            }
            Some(inputs)
        }
        Err(error) => {
            let warning = ConnectWarning::RunnerFilesPrepareFailed(&error);
            output.stderr(&warning.line(style, redactor));
            None
        }
    };
    Some((
        Prepared {
            settings,
            checkout,
            platform,
            bundled,
            checkout_id,
            runner,
        },
        config.package_root_folders(),
    ))
}

fn unsupported(style: &Style, redactor: &Redactor, terminal: &dyn Terminal) -> ExitCode {
    terminal.stderr(&style.error(
        Code::ConnectUnsupportedPlatform,
        fixed!("mokly connect runs on Linux and macOS only."),
        redactor,
    ));
    ExitCode::FAILURE
}

#[cfg(unix)]
struct TerminalOutput(Arc<dyn Terminal>);

#[cfg(unix)]
impl Output for TerminalOutput {
    fn stdout(&self, text: &SafeText) {
        self.0.stdout(text);
    }

    fn stderr(&self, text: &SafeText) {
        self.0.stderr(text);
    }
}
