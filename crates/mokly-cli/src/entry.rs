//! Real environment and terminal composition for the mokly binary.

use std::env;
use std::ffi::OsString;
use std::fmt::{self, Display};
use std::io::{self, IsTerminal};
use std::process::ExitCode;
use std::sync::Arc;

#[cfg(unix)]
use mokly_cli::connect::{
    environment::{SEARCH_PATHS, absolute_entries},
    runner::{gh_helper, helpers::Helper},
};
use mokly_cli::grammar::{Skills, Verb};
use mokly_cli::options::{Environment, validate};
use mokly_cli::output::{Style, select};
use mokly_cli::parsing::{ParseError, parse};
#[cfg(unix)]
use mokly_cli::redaction::Message;
use mokly_cli::redaction::{Computed, Redactor, SafeText};
#[cfg(unix)]
use mokly_cli::temporary_files;
use mokly_cli::version::MoklyVersion;
use mokly_model::fixed;
use mokly_publish::redaction::Secret;
#[cfg(target_os = "linux")]
use rustix::process::{DumpableBehavior, set_dumpable_behavior};
use terminal_size::{Width, terminal_size};

#[cfg(unix)]
use crate::entry_mcp;
use crate::serve_lifeline::{self, Lifeline};
use crate::serve_terminal::ServeTerminal;
use crate::terminal::{Screen, SystemTerminal, Terminal};
use crate::{entry_connect, entry_login, entry_publish, entry_serve, entry_skills};

pub(super) fn main() -> ExitCode {
    let terminal: Arc<dyn Terminal> = Arc::new(SystemTerminal::default());
    let raw_arguments: Vec<OsString> = env::args_os().collect();
    let arguments: Vec<_> = raw_arguments
        .iter()
        .map(|value| value.to_string_lossy().into_owned())
        .collect();
    let token = env::var("MOKLY_TOKEN").ok().map(Secret::new);
    let connect_code = env::var("MOKLY_CONNECT_CODE").ok().map(Secret::new);
    let redactor = Arc::new(
        Redactor::collect(&arguments, token.as_ref().map(Secret::expose))
            .with_secret(connect_code.as_ref().map(Secret::expose)),
    );
    #[cfg(unix)]
    if let Some(helper) = Helper::parse(&raw_arguments) {
        return run_helper(helper, &redactor, terminal.as_ref());
    }
    let parsed = parse(&raw_arguments);
    let reporter = select(
        arguments
            .iter()
            .any(|argument| argument == "--debug-timings"),
        env::var("MOKLY_OUTPUT").ok().as_deref(),
        env::var("CI").ok().as_deref(),
        io::stdout().is_terminal(),
        matches!(&parsed, Ok(cli) if matches!(cli.command, None | Some(Verb::Serve(_)))),
    );
    let (stdout, stderr) = (Screen::stdout(), Screen::stderr());
    let style = Style {
        mode: reporter.text_mode(),
        color: env::var_os("NO_COLOR").is_none()
            && (env::var_os("FORCE_COLOR").is_some()
                || (stderr == Screen::Rows
                    && stdout != Screen::FullLines
                    && env::var("TERM").ok().as_deref() != Some("dumb"))),
        ascii: cfg!(windows)
            && env::var_os("WT_SESSION").is_none()
            && env::var_os("TERM_PROGRAM").is_none()
            && env::var_os("TERM").is_none(),
        columns: terminal_size().map_or(
            80,
            |(Width(width), _)| if width > 0 { usize::from(width) } else { 80 },
        ),
    };
    #[cfg(debug_assertions)]
    let style = Style {
        columns: crate::test_faults::columns(style.columns),
        ..style
    };
    let mut cli = match parsed {
        Ok(cli) => cli,
        Err(ParseError::Help(help)) => {
            let mut text = SafeText::default();
            text.push_computed(HelpText(&help));
            terminal.stdout(&text);
            return ExitCode::SUCCESS;
        }
        Err(ParseError::Version) => {
            let mut text = SafeText::default();
            text.push_computed(MoklyVersion);
            text.push_fixed(fixed!("\n"));
            terminal.stdout(&text);
            return ExitCode::SUCCESS;
        }
        Err(ParseError::Invalid(failure)) => {
            terminal.stderr(&style.failure(&failure, &redactor));
            return ExitCode::FAILURE;
        }
    };
    #[cfg(unix)]
    temporary_files::configure();
    if let Some(Verb::Connect(options)) = &cli.command {
        // The children of Connect run checkout code as the same user. This flag closes
        // the start environment and the memory of this process to them. A child that
        // starts a program is dumpable again.
        #[cfg(target_os = "linux")]
        let _ = set_dumpable_behavior(DumpableBehavior::NotDumpable);
        return entry_connect::run(
            options,
            connect_code.as_ref().map(Secret::expose),
            &style,
            redactor.as_ref(),
            terminal,
        );
    }
    if let Some(status) = entry_login::run(cli.command.as_ref(), &style, &redactor, &terminal) {
        return status;
    }
    if let Some(Verb::Skills(Skills::Install(options))) = &cli.command {
        return entry_skills::run(options, &style, &redactor, terminal.as_ref());
    }
    #[cfg(unix)]
    if let Some(Verb::Mcp(_)) = &cli.command {
        return entry_mcp::run(terminal, &style, &redactor);
    }
    let environment = Environment {
        sidecars: env::var("MOKLY_SIDECARS").ok(),
        sidecar_timeout_ms: env::var("MOKLY_SIDECAR_TIMEOUT_MS").ok(),
        endpoint: env::var("MOKLY_ENDPOINT").ok(),
        token,
        cores: std::thread::available_parallelism().map_or(1, usize::from),
    };
    if let Err(failure) = validate(&mut cli, &environment) {
        terminal.stderr(&style.failure(&failure, &redactor));
        return ExitCode::FAILURE;
    }
    if let Some(Verb::Publish(publish)) = &cli.command {
        return entry_publish::run(publish, &style, redactor, terminal);
    }
    if let Some(Verb::Build(options)) = &cli.command {
        return crate::entry_build::run(options, &style, redactor, terminal);
    }
    let (common, options) = match &cli.command {
        Some(Verb::Serve(command)) => (&command.common, &command.options),
        _ => (&cli.common, &cli.serve),
    };
    let lifeline = serve_lifeline::choose(take_lifeline().as_deref(), serve_lifeline::input());
    let reporter = Arc::new(ServeTerminal::new(terminal, reporter));
    let lifeline = lifeline.unwrap_or_else(|warning| {
        reporter.stderr(&warning.line(&style));
        Lifeline::Off
    });
    let status = entry_serve::run(
        common,
        options,
        &style,
        redactor,
        reporter.clone(),
        lifeline,
    );
    reporter.finish(status)
}

/// The help text that clap renders for the requested command.
struct HelpText<'a>(&'a str);

impl Display for HelpText<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0)
    }
}

/// clap renders the help from the static command definitions of
/// `grammar.rs`, with the file name of the program as the command name, and
/// it echoes no argument value. Help printed without redaction before, so it
/// keeps its bytes.
impl Computed for HelpText<'_> {}

/// Read the host's lifeline request and remove it, so that no child of Serve inherits it.
fn take_lifeline() -> Option<OsString> {
    let value = env::var_os(serve_lifeline::VARIABLE);
    // SAFETY: Only the binary's main thread is running here. Serve starts its
    // threads, builds its Tokio runtime, and starts all child processes after
    // this call.
    unsafe {
        env::remove_var(serve_lifeline::VARIABLE);
    }
    value
}

#[cfg(unix)]
fn run_helper(helper: Helper<'_>, redactor: &Redactor, terminal: &dyn Terminal) -> ExitCode {
    let runtime = match tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            terminal.stderr(&helper_error(&error, redactor));
            return ExitCode::FAILURE;
        }
    };
    let error = match helper {
        Helper::Mcp => runtime
            .block_on(runner_cli::serve_mcp())
            .err()
            .map(|error| error.to_string()),
        Helper::GitCredential(operation) => runtime
            .block_on(runner_cli::git_credential(&operation.to_string_lossy()))
            .err()
            .map(|error| error.to_string()),
        Helper::Gh { program, arguments } => {
            Some(gh_helper::run(&runtime, program, arguments).to_string())
        }
    };
    if let Some(error) = error {
        terminal.stderr(&helper_error(&error, redactor));
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    }
}

/// The error line of an agent-runner helper. The error text is input.
#[cfg(unix)]
fn helper_error(error: &dyn Display, redactor: &Redactor) -> SafeText {
    redactor.redact(&Message::new().input(error).fixed(fixed!("\n")))
}

/// Read the endpoint and prepare the environment that Connect's children inherit.
#[cfg(unix)]
pub(super) fn prepare_connect_environment() -> Option<String> {
    let endpoint = env::var("MOKLY_ENDPOINT").ok();
    // SAFETY: Only the binary's main thread is running here. Connect starts
    // all child processes and builds the Tokio runtime after this call.
    unsafe {
        env::remove_var("MOKLY_CONNECT_CODE");
        env::remove_var("MOKLY_ENDPOINT");
        for (name, form) in SEARCH_PATHS {
            if let Some(value) = env::var_os(name) {
                match absolute_entries(&value, form) {
                    Some(entries) => env::set_var(name, entries),
                    None => env::remove_var(name),
                }
            }
        }
    }
    endpoint
}
