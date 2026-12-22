//! Compose the platform services for the hidden Host command.

use std::env;
use std::io;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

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
use mokly_cli::grammar::Host;
use mokly_cli::host::checkout_detail;
use mokly_cli::host::input::StandardInput;
use mokly_cli::host::lifecycle::{CommandLifecycle, Lifecycle, RunExit};
use mokly_cli::host::run::{Prepared, Services};
use mokly_cli::host::settings::Settings;
use mokly_cli::host::stderr::Stderr;
use mokly_cli::host::stdout::{ProtocolOutput, queued_stdout};
use mokly_cli::host::writers::Drain;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_cli::version::VERSION;
use mokly_cli::warnings::WarningLayer;
use mokly_git::{control, system::SystemRunner};
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::ServeSource;
use mokly_model::fixed;
use mokly_platform::processes::{ProcessGroups, SystemProcessGroups};
use mokly_sidecar::process_clock::SystemClock;
use tracing_subscriber::{Registry, layer::SubscriberExt};

use crate::terminal::Terminal;

const OUTPUT_DRAIN: Duration = Duration::from_secs(1);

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
    let (stderr, stderr_drain) = match TerminalOutput::start(terminal.clone()) {
        Ok(output) => output,
        Err(_) => {
            terminal.stderr(&style.error(
                Code::ServerFailed,
                fixed!("The host command could not start its standard error writer."),
                redactor,
            ));
            return ExitCode::FAILURE;
        }
    };
    let (stdout, stdout_drain) = match queued_stdout(io::stdout()) {
        Ok(output) => output,
        Err(_) => {
            stderr.stderr(&style.error(
                Code::ServerFailed,
                fixed!("The host command could not start its standard output writer."),
                redactor,
            ));
            stderr_drain.finish(OUTPUT_DRAIN);
            return ExitCode::FAILURE;
        }
    };
    let exit = run_host(
        options,
        &style,
        redactor,
        Arc::new(stderr),
        Box::new(stdout),
    );
    let allowance = if exit.as_ref().is_some_and(|exit| exit.forced) {
        Duration::ZERO
    } else {
        OUTPUT_DRAIN
    };
    stdout_drain.finish(allowance);
    stderr_drain.finish(allowance);
    exit.map_or(ExitCode::FAILURE, |exit| ExitCode::from(exit.status))
}

fn run_host(
    options: &Host,
    style: &Style,
    redactor: &Redactor,
    output: Arc<dyn Output>,
    stdout: Box<dyn ProtocolOutput>,
) -> Option<RunExit> {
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
    let prepared = prepare(options, &checkout_reader, style, redactor, output.as_ref())?;
    let command = Services {
        launcher: &SystemLauncher::new(groups.clone()),
        probe: &SystemProbe { groups },
        checkout_reader,
        serve_pause: &TokioPause,
        branch_pause: &TokioPause,
        reporter: &reporter,
    };
    let clock = Arc::new(SystemClock::new());
    let lifecycle: &dyn Lifecycle = &CommandLifecycle {
        command: &command,
        signals: &SystemSignals::new(clock.clone()),
        clock,
        input: &StandardInput::new(reporter.clone()),
        reporter: &reporter,
    };
    match lifecycle.run(&prepared, stdout) {
        Ok(exit) => Some(exit),
        Err(error) => {
            output.stderr(&style.error(Code::ServerFailed, error.detail(), redactor));
            None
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
struct TerminalOutput(Stderr);

impl TerminalOutput {
    fn start(terminal: Arc<dyn Terminal>) -> io::Result<(Self, Drain)> {
        let (queue, drain) = Stderr::start(move |text| terminal.stderr(text))?;
        Ok((Self(queue), drain))
    }
}

impl Output for TerminalOutput {
    fn stdout(&self, text: &SafeText) {
        self.stderr(text);
    }

    fn stderr(&self, text: &SafeText) {
        self.0.send(text);
    }
}

#[cfg(test)]
#[path = "_tests_/entry_host_tests.rs"]
mod entry_host_tests;
