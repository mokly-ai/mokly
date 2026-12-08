//! Real environment and terminal composition for the mokly binary.

use std::env;
use std::ffi::OsString;
use std::io::{self, IsTerminal};
use std::process::ExitCode;
use std::sync::Arc;

#[cfg(unix)]
use mokly_cli::connect::{
    environment::{SEARCH_PATHS, absolute_entries},
    runner::helpers::Helper,
};
use mokly_cli::grammar::Verb;
use mokly_cli::options::{Environment, validate};
use mokly_cli::output::{Style, select};
use mokly_cli::parsing::{ParseError, parse};
use mokly_cli::redaction::Redactor;
use mokly_cli::version::VERSION;
use mokly_publish::redaction::Secret;
use terminal_size::{Width, terminal_size};

use crate::serve_lifeline::{self, Lifeline};
use crate::serve_terminal::ServeTerminal;
use crate::terminal::{SystemTerminal, Terminal};
use crate::{entry_connect, entry_publish, entry_serve};

pub(super) fn main() -> ExitCode {
    let terminal: Arc<dyn Terminal> = Arc::new(SystemTerminal::default());
    let arguments: Vec<_> = env::args_os()
        .map(|value| value.to_string_lossy().into_owned())
        .collect();
    #[cfg(unix)]
    if let Some(helper) = Helper::parse(&arguments) {
        return run_helper(helper, terminal.as_ref());
    }
    let token = env::var("MOKLY_TOKEN").ok().map(Secret::new);
    let connect_code = env::var("MOKLY_CONNECT_CODE").ok().map(Secret::new);
    let redactor = Arc::new(
        Redactor::collect(&arguments, token.as_ref().map(Secret::expose))
            .with_secret(connect_code.as_ref().map(Secret::expose)),
    );
    let parsed = parse(&arguments);
    let reporter = select(
        arguments
            .iter()
            .any(|argument| argument == "--debug-timings"),
        env::var("MOKLY_OUTPUT").ok().as_deref(),
        env::var("CI").ok().as_deref(),
        io::stdout().is_terminal(),
        matches!(&parsed, Ok(cli) if matches!(cli.command, None | Some(Verb::Serve(_)))),
    );
    let style = Style {
        mode: reporter.text_mode(),
        color: env::var_os("NO_COLOR").is_none()
            && (env::var_os("FORCE_COLOR").is_some()
                || (io::stderr().is_terminal()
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
            terminal.stdout(&help);
            return ExitCode::SUCCESS;
        }
        Err(ParseError::Version) => {
            terminal.stdout(&format!("{VERSION}\n"));
            return ExitCode::SUCCESS;
        }
        Err(ParseError::Invalid(failure)) => {
            terminal.stderr(&style.failure(&failure, &redactor));
            return ExitCode::FAILURE;
        }
    };
    if let Some(Verb::Connect(options)) = &cli.command {
        return entry_connect::run(
            options,
            connect_code.as_ref().map(Secret::expose),
            &style,
            redactor.as_ref(),
            terminal,
        );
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
        reporter.stderr(&warning.line(&style, &redactor));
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
fn run_helper(helper: Helper<'_>, terminal: &dyn Terminal) -> ExitCode {
    let runtime = match tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            terminal.stderr(&format!("{error}\n"));
            return ExitCode::FAILURE;
        }
    };
    let error = match helper {
        Helper::Mcp => runtime
            .block_on(runner_cli::serve_mcp())
            .err()
            .map(|error| error.to_string()),
        Helper::GitCredential(operation) => runtime
            .block_on(runner_cli::git_credential(operation))
            .err()
            .map(|error| error.to_string()),
    };
    if let Some(error) = error {
        terminal.stderr(&format!("{error}\n"));
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    }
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
