//! Compose the platform services for the hidden Host command.

use std::env;
use std::io;
use std::process::ExitCode;
use std::sync::Arc;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::BuildError;
use mokly_cli::build_output::failure_diagnostics;
use mokly_cli::codes::Code;
use mokly_cli::connect::backoff::TokioPause;
use mokly_cli::connect::checkout::{CheckoutError, GitCheckout};
use mokly_cli::connect::lines::{Output, Reporter};
use mokly_cli::connect::serve::launch::SystemLauncher;
use mokly_cli::connect::serve::select::{SelectedCli, SystemProbe};
use mokly_cli::connect::signals::SystemSignals;
use mokly_cli::connect::warnings::WarningSink;
use mokly_cli::fixed;
use mokly_cli::grammar::Host;
use mokly_cli::host::checkout_detail;
use mokly_cli::host::input::StandardInput;
use mokly_cli::host::lifecycle::{CommandLifecycle, Lifecycle};
use mokly_cli::host::run::{Prepared, Services};
use mokly_cli::host::settings::Settings;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_cli::version::VERSION;
use mokly_cli::warnings::WarningLayer;
use mokly_git::{control, system::SystemRunner};
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::ServeSource;
use mokly_platform::processes::{ProcessGroups, SystemProcessGroups};
use mokly_sidecar::process_clock::SystemClock;
use tracing_subscriber::{Registry, layer::SubscriberExt};

use crate::terminal::Terminal;

/// Start the host with plain diagnostics and a raw stdout protocol.
pub(super) fn run(
    options: &Host,
    style: &Style,
    redactor: &Redactor,
    terminal: Arc<dyn Terminal>,
) -> ExitCode {
    let style = Style {
        mode: Mode::Plain,
        ..style.clone()
    };
    let output: Arc<dyn Output> = Arc::new(TerminalOutput(terminal));
    let reporter = Arc::new(Reporter::new(
        output.clone(),
        style.clone(),
        redactor.clone(),
    ));
    let _ = tracing::subscriber::set_global_default(Registry::default().with(WarningLayer::new(
        Arc::new(WarningSink::new(reporter.clone())),
    )));
    let groups: Arc<dyn ProcessGroups> = Arc::new(SystemProcessGroups);
    let checkout_reader = Arc::new(GitCheckout {
        runner: Arc::new(SystemRunner {
            clock: Arc::new(control::SystemClock::default()),
            cancellation: Arc::new(control::Token::default()),
            groups: groups.clone(),
        }),
    });
    let Some(prepared) = prepare(options, &checkout_reader, &style, redactor, output.as_ref())
    else {
        return ExitCode::FAILURE;
    };
    let command = Services {
        launcher: &SystemLauncher::new(groups.clone()),
        probe: &SystemProbe { groups },
        checkout_reader,
        serve_pause: &TokioPause,
        branch_pause: &TokioPause,
        reporter: &reporter,
    };
    let lifecycle: &dyn Lifecycle = &CommandLifecycle {
        command: &command,
        signals: &SystemSignals::new(Arc::new(SystemClock::new())),
        input: &StandardInput,
        reporter: &reporter,
    };
    match lifecycle.run(&prepared, Box::new(io::stdout())) {
        Ok(status) => ExitCode::from(status),
        Err(error) => {
            output.stderr(&style.error(Code::ServerFailed, error.detail(), redactor));
            ExitCode::FAILURE
        }
    }
}

fn prepare(
    options: &Host,
    reader: &GitCheckout,
    style: &Style,
    redactor: &Redactor,
    output: &dyn Output,
) -> Option<Prepared> {
    let settings = match Settings::new(options) {
        Ok(settings) => settings,
        Err(failure) => {
            output.stderr(&style.failure(&failure, redactor));
            return None;
        }
    };
    let Ok(cwd) = env::current_dir() else {
        output.stderr(&style.error(
            Code::GitFailed,
            checkout_detail(&CheckoutError::WorkTree),
            redactor,
        ));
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
    let (Ok(executable), Ok(version)) = (env::current_exe(), CliVersion::new(VERSION)) else {
        output.stderr(&style.error(
            Code::ServerFailed,
            fixed!("The host command could not locate the bundled CLI and its version."),
            redactor,
        ));
        return None;
    };
    let bundled = SelectedCli {
        executable,
        version,
        source: ServeSource::Bundled,
    };
    match Prepared::new(settings, &config.file, reader, bundled) {
        Ok(prepared) => Some(prepared),
        Err(error) => {
            output.stderr(&style.error(Code::GitFailed, checkout_detail(&error), redactor));
            None
        }
    }
}

/// Route any terminal text from the shared serve code to stderr.
struct TerminalOutput(Arc<dyn Terminal>);

impl Output for TerminalOutput {
    fn stdout(&self, text: &SafeText) {
        self.0.stderr(text);
    }

    fn stderr(&self, text: &SafeText) {
        self.0.stderr(text);
    }
}
