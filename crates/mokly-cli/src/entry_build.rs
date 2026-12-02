//! Build command entry with signals, a static transaction, and terminal completion.

use std::env;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Instant;

use mokly_cli::build::BuildError;
use mokly_cli::build_output;
use mokly_cli::codes::Code;
use mokly_cli::grammar::Build;
use mokly_cli::output::Style;
use mokly_cli::redaction::Redactor;
use mokly_model::output::artifact::Artifact;

use crate::interrupts::Interrupts;
use crate::one_shot::{Lines, command_output};
use crate::static_runtime::{self, Context};
use crate::terminal::Terminal;
use crate::{command_diagnostics, render_runtime, serve_trace};

pub(super) fn run(
    options: &Build,
    style: &Style,
    redactor: Arc<Redactor>,
    terminal: Arc<dyn Terminal>,
) -> ExitCode {
    let (progress, terminal) = command_output(style, options.common.debug_timings, terminal);
    let cache = render_runtime::cache();
    if options.common.debug_timings {
        serve_trace::install(
            terminal.clone(),
            format!("build-{}", std::process::id()),
            redactor.clone(),
            cache.clone(),
        );
    }
    let timing = tracing::info_span!("build", status = "error").entered();
    let started = Instant::now();
    let cwd = match env::current_dir() {
        Ok(cwd) => cwd,
        Err(error) => {
            timing.exit();
            terminal.stderr(&style.error(Code::ConfigInvalid, &error.to_string(), &redactor));
            return ExitCode::FAILURE;
        }
    };
    let interrupts = match Interrupts::new() {
        Ok(value) => value,
        Err(error) => {
            timing.exit();
            terminal.stderr(&style.error(Code::BuildInvalid, &error.to_string(), &redactor));
            return ExitCode::FAILURE;
        }
    };
    let lines = Arc::new(Lines::new(
        style.clone(),
        redactor.clone(),
        terminal.clone(),
        cwd.clone(),
        progress,
    ));
    let context = Context {
        style: style.clone(),
        redactor: redactor.clone(),
        cancellation: interrupts.cancellation.clone(),
        pool: interrupts.pool.clone(),
        phases: lines.clone(),
        cache,
        documents: Arc::default(),
    };
    let result = build(&cwd, options, &context);
    lines.clear();
    match result {
        Ok((artifact, root)) => {
            timing.record("status", "ok");
            lines.built(&artifact, &root, started.elapsed());
            ExitCode::SUCCESS
        }
        Err(error) => {
            timing.exit();
            terminal.stderr(&build_output::failure(style, &error, &redactor, &cwd));
            command_diagnostics::emit(&error, terminal.as_ref(), &redactor);
            ExitCode::FAILURE
        }
    }
}

/// Run a build and settle its render store before reporting the result.
pub(super) fn build(
    cwd: &Path,
    options: &Build,
    context: &Context,
) -> Result<(Artifact, PathBuf), BuildError> {
    let result = static_runtime::run(cwd, options, context, None);
    if result.is_ok() {
        context.documents.complete(context.cancellation.as_ref());
    }
    context.documents.release();
    result
}
