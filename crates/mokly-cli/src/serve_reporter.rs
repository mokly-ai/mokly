//! CLI-owned typed render and manual-rebuild diagnostics.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::diagnostic::Warning;
use mokly_cli::build::{BuildError, BuildSummary};
use mokly_cli::build_output;
use mokly_cli::cancellation::Cancellation;
use mokly_cli::computed_values::ClockTime;
use mokly_cli::fixed;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_cli::{error_blocks, serve_errors, serve_output, watch_output};
use mokly_graph::error::GraphError;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::diagnostics::{Diagnostics, FailureText};
use mokly_server::error::ServerError;
use mokly_watch::event::Batch;
use tokio::sync::mpsc;

use crate::serve_rebuild::RebuildReporter;
use crate::serve_warnings::{AttemptWarnings, WarningScopes};
use crate::terminal::Terminal;

#[cfg_attr(test, unimock::unimock(api = GitRefreshMock))]
pub(super) trait GitRefresh: Send + Sync {
    fn refreshing(&self, reference: &str);
}

impl GitRefresh for ServeLines {
    fn refreshing(&self, reference: &str) {
        if self.cancellation.requested() {
            return;
        }
        self.terminal.stdout(&watch_output::git_refresh(
            &self.style,
            reference,
            now(),
            &self.redactor,
        ));
    }
}

pub(super) struct ServeLines {
    pub(super) rebuild: Option<mpsc::Sender<()>>,
    pub(super) cwd: PathBuf,
    pub(super) cancellation: Arc<dyn Cancellation>,
    pub(super) terminal: Arc<dyn Terminal>,
    pub(super) style: Style,
    pub(super) redactor: Arc<Redactor>,
}
impl Diagnostics for ServeLines {
    fn accept_failed(&self, error: &io::Error) {
        self.terminal.stderr(&serve_output::accept_failure(
            &self.style,
            &error.to_string(),
            &self.redactor,
        ));
    }
    fn accept_recovered(&self) {
        self.terminal
            .stderr(&serve_output::accept_recovery(&self.style, &self.redactor));
    }
    fn failed(&self, error: &ServerError) {
        if self.cancellation.requested() {
            return;
        }
        let watching = self.rebuild.is_some();
        let blocks = serve_errors::render_failure(&self.style, error, watching, &self.redactor);
        if let ServerError::Render {
            source: GraphError::InputsChanged { .. },
        } = error
            && let Some(rebuild) = &self.rebuild
        {
            let _ = rebuild.try_send(());
        }
        self.terminal.stderr(&error_blocks::text(blocks));
    }
}
impl FailureText for ServeLines {
    fn diagnostics(&self, error: &ServerError) -> Vec<BuildDiagnostic> {
        let watching = self.rebuild.is_some();
        let blocks =
            serve_errors::render_failure(&error_blocks::plain(), error, watching, &self.redactor);
        error_blocks::records(blocks)
    }
}
impl RebuildReporter for ServeLines {
    fn watcher_rescan(&self) {
        let mut text = SafeText::from(self.style.mode.warning_prefix());
        text.push_fixed(fixed!(
            "Watch notifications were lost. Rescanning catalogue inputs."
        ));
        let line = if self.style.mode == Mode::Plain {
            text
        } else {
            text.bounded(self.style.columns)
        };
        self.terminal
            .stderr(&(line + &SafeText::from(fixed!("\n"))));
    }

    fn watched_catalogue_failure(
        &self,
        batch: &Batch,
        repository: &Path,
        warnings: &[Warning],
        error: &BuildError,
    ) {
        if self.cancellation.requested() {
            return;
        }
        let warnings = build_output::warnings(&self.style, warnings, &self.redactor);
        let plain = Style {
            mode: Mode::Plain,
            color: false,
            ..self.style.clone()
        };
        let diagnostics = if self.style.mode == Mode::Plain {
            build_output::failure_diagnostics(&plain, error, &self.redactor)
        } else {
            mokly_cli::watch_diagnostics::diagnostics(&plain, error, &self.redactor)
        };
        self.failure_line(batch, repository, &warnings, &diagnostics);
    }
    fn watched_server_failure(
        &self,
        batch: &Batch,
        repository: &Path,
        warnings: &[Warning],
        error: &ServerError,
    ) {
        if self.cancellation.requested() {
            return;
        }
        let plain = Style {
            mode: Mode::Plain,
            color: false,
            ..self.style.clone()
        };
        let diagnostics = serve_errors::failure(&plain, error, &self.redactor);
        let warnings = build_output::warnings(&self.style, warnings, &self.redactor);
        self.failure_line(batch, repository, &warnings, &diagnostics);
    }
    fn watched(
        &self,
        batch: &Batch,
        repository: &Path,
        summary: Option<&BuildSummary>,
        elapsed: Duration,
    ) {
        if self.cancellation.requested() {
            return;
        }
        if let Some(summary) = summary {
            self.terminal.stderr(&build_output::warnings(
                &self.style,
                &summary.warnings,
                &self.redactor,
            ));
        }
        let line = watch_output::line(
            &self.style,
            batch,
            repository,
            now(),
            elapsed,
            summary.is_some(),
            &self.redactor,
        );
        if summary.is_some() {
            self.terminal.stdout(&line);
        } else {
            self.terminal.stderr(&line);
        }
    }
    fn completed(&self, summary: &BuildSummary, elapsed: Duration) {
        self.terminal.stderr(&build_output::warnings(
            &self.style,
            &summary.warnings,
            &self.redactor,
        ));
        self.terminal
            .stdout(&serve_output::catalogue(&self.style, summary, elapsed));
    }
    fn catalogue_failure(&self, warnings: &[Warning], error: &BuildError) {
        if self.cancellation.requested() {
            return;
        }
        self.terminal.stderr(
            &(build_output::warnings(&self.style, warnings, &self.redactor)
                + &build_output::failure_diagnostics(&self.style, error, &self.redactor)
                + &mokly_cli::recovery_output::build(error, &self.cwd, &self.redactor)),
        );
        if self.style.mode == Mode::Rich {
            let line = SafeText::from(fixed!("  The last good catalogue is still being served."));
            self.terminal
                .stderr(&(line.bounded(self.style.columns) + &SafeText::from(fixed!("\n"))));
        }
    }
    fn server_failure(&self, warnings: &[Warning], error: &ServerError) {
        if self.cancellation.requested() {
            return;
        }
        self.terminal.stderr(&build_output::warnings(
            &self.style,
            warnings,
            &self.redactor,
        ));
        Diagnostics::failed(self, error);
    }
    fn catalogue_diagnostics(&self, error: &BuildError) -> Vec<BuildDiagnostic> {
        let blocks = build_output::failure_blocks(&error_blocks::plain(), error, &self.redactor);
        error_blocks::records(blocks)
    }
    fn server_diagnostics(&self, error: &ServerError) -> Vec<BuildDiagnostic> {
        let blocks = serve_errors::failure_blocks(&error_blocks::plain(), error, &self.redactor);
        error_blocks::records(blocks)
    }
}

impl ServeLines {
    /// Flush the current attempt before a fatal Serve diagnostic.
    pub(super) fn terminating_failure(&self, scopes: &dyn WarningScopes) {
        scopes.current().terminate(&|warnings| {
            self.terminal.stderr(&build_output::warnings(
                &self.style,
                warnings,
                &self.redactor,
            ));
        });
    }
    /// Report startup warnings, diagnostics, and full recovery paths in order.
    pub(super) fn preparation_failed(&self, attempt: &dyn AttemptWarnings, error: &BuildError) {
        attempt.finish(&build_output::warning_records(error), true, &|warnings| {
            self.terminal.stderr(
                &(build_output::warnings(&self.style, warnings, &self.redactor)
                    + &build_output::failure_diagnostics(&self.style, error, &self.redactor)
                    + &mokly_cli::recovery_output::build(error, &self.cwd, &self.redactor)),
            );
        });
    }
    fn failure_line(
        &self,
        batch: &Batch,
        repository: &Path,
        warnings: &SafeText,
        diagnostics: &SafeText,
    ) {
        self.terminal.stderr(&watch_output::failure(
            &self.style,
            batch,
            repository,
            now(),
            warnings,
            diagnostics,
            &self.redactor,
        ));
    }
}

/// The local clock time of a watch line.
fn now() -> ClockTime {
    ClockTime(chrono::Local::now().time())
}

#[cfg(test)]
#[path = "_tests_/serve_reporter_tests.rs"]
mod serve_reporter_tests;

#[cfg(test)]
#[path = "_tests_/serve_failure_warning_tests.rs"]
mod serve_failure_warning_tests;

#[cfg(test)]
#[path = "_tests_/asset_rebuild_tests.rs"]
mod asset_rebuild_tests;
