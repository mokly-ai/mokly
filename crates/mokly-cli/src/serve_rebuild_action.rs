//! A candidate retains its warning scope through preparation, projection, and adoption.

use std::sync::Arc;

use mokly_catalogue::diagnostic::Warning;
use mokly_cli::build::{BuildError, BuildSummary};
use mokly_cli::build_output;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::error::ServerError;
use mokly_server::snapshot::RebuildInstall;
use mokly_watch::event::Batch;

use crate::compile_lookups;
use crate::serve_rebuild::ManualRebuilds;
use crate::serve_warnings::AttemptWarnings;

/// How one rebuild ended.
pub(super) enum Outcome {
    /// Serve adopted the new catalogue.
    Adopted(BuildSummary),
    /// Serve kept the last good catalogue and reported these errors.
    Failed(Vec<BuildDiagnostic>),
    /// Serve stopped before the rebuild ended, so nothing was reported.
    Stopped,
}

impl ManualRebuilds {
    /// Report a failed preparation, and give its errors for the rebuild record.
    fn failed_catalogue(
        &self,
        batch: &Batch,
        attempt: &dyn AttemptWarnings,
        error: &BuildError,
    ) -> Vec<BuildDiagnostic> {
        self.preparation.discard();
        let diagnostics = self.reporter.catalogue_diagnostics(error);
        if let Some(watch) = &self.watching {
            let bundle = self.preparation.bundle_repairs();
            watch.failed(
                compile_lookups::with_bundle(error, bundle).as_deref(),
                &diagnostics,
            );
        }
        attempt.finish(&build_output::warning_records(error), true, &|warnings| {
            if let Some(watch) = &self.watching {
                self.reporter.watched_catalogue_failure(
                    batch,
                    &watch.plan().repository,
                    warnings,
                    error,
                );
            } else {
                self.reporter.catalogue_failure(warnings, error);
            }
        });
        diagnostics
    }
    /// Report a failed projection or adoption, and give its errors for the rebuild record.
    pub(super) fn failed_server(
        &self,
        batch: &Batch,
        attempt: &dyn AttemptWarnings,
        warnings: &[Warning],
        error: &ServerError,
    ) -> Vec<BuildDiagnostic> {
        self.preparation.discard();
        let diagnostics = self.reporter.server_diagnostics(error);
        if let Some(watch) = &self.watching {
            watch.failed(self.preparation.bundle_repairs().as_ref(), &diagnostics);
        }
        attempt.finish(warnings, true, &|warnings| {
            if let Some(watch) = &self.watching {
                self.reporter.watched_server_failure(
                    batch,
                    &watch.plan().repository,
                    warnings,
                    error,
                );
            } else {
                self.reporter.server_failure(warnings, error);
            }
        });
        diagnostics
    }
    pub(super) fn rebuild(&self, batch: &Batch, attempt: Arc<dyn AttemptWarnings>) -> Outcome {
        if let Some(watch) = &self.watching {
            watch.begin();
        }
        let mut prepared = match self.preparation.prepare(&self.cwd, &self.options) {
            Ok(prepared) => prepared,
            Err(error) => {
                tracing::Span::current().record("status", "error");
                return Outcome::Failed(self.failed_catalogue(batch, attempt.as_ref(), &error));
            }
        };
        if !self.candidates.active() {
            self.preparation.discard();
            return Outcome::Stopped;
        }
        let mut candidate = if let Some(watch) = &self.watching {
            match watch.candidate(&prepared) {
                Ok(candidate) => Some(candidate),
                Err(error) => {
                    let warnings = &prepared.summary.warnings;
                    return Outcome::Failed(self.failed_server(
                        batch,
                        attempt.as_ref(),
                        warnings,
                        &error,
                    ));
                }
            }
        } else {
            None
        };
        if prepared.recheck_vite_setup
            || candidate
                .as_ref()
                .is_some_and(|candidate| candidate.recheck)
        {
            let first_warnings = prepared.summary.warnings.clone();
            if let Some(watch) = &self.watching {
                watch.begin();
            }
            prepared = match self.preparation.prepare(&self.cwd, &self.options) {
                Ok(prepared) => prepared,
                Err(error) => {
                    attempt.report(&first_warnings, false);
                    return Outcome::Failed(self.failed_catalogue(batch, attempt.as_ref(), &error));
                }
            };
            if let Some(watch) = &self.watching
                && let Some(candidate) = &mut candidate
                && let Err(error) = watch.recheck(candidate, &prepared)
            {
                attempt.report(&first_warnings, false);
                let warnings = &prepared.summary.warnings;
                return Outcome::Failed(self.failed_server(
                    batch,
                    attempt.as_ref(),
                    warnings,
                    &error,
                ));
            }
        }
        attempt.report(&prepared.summary.warnings, false);
        let mut previous = self.publications.current();
        let Some(revision) = previous.index.revision.checked_add(1) else {
            return Outcome::Stopped;
        };
        let mut snapshot =
            match self
                .states
                .replace(&prepared, revision, &previous, attempt.clone())
            {
                Ok(snapshot) => snapshot,
                Err(error) => {
                    let warnings = &prepared.summary.warnings;
                    return Outcome::Failed(self.failed_server(
                        batch,
                        attempt.as_ref(),
                        warnings,
                        &error,
                    ));
                }
            };
        while self.candidates.active() {
            let install = snapshot.install_rebuild(&previous, self.writer.as_ref());
            if matches!(install, RebuildInstall::Installed) {
                if let (Some(watch), Some(candidate)) = (&self.watching, candidate.take()) {
                    watch.clone().adopt(candidate, &prepared);
                }
                self.preparation.adopted(&prepared);
                return Outcome::Adopted(prepared.summary);
            }
            previous = self.publications.current();
            let Some(revision) = previous.index.revision.checked_add(1) else {
                return Outcome::Stopped;
            };
            match install {
                RebuildInstall::RefusedReuse => {
                    snapshot =
                        match self
                            .states
                            .replace(&prepared, revision, &previous, attempt.clone())
                        {
                            Ok(snapshot) => snapshot,
                            Err(error) => {
                                return Outcome::Failed(self.failed_server(
                                    batch,
                                    attempt.as_ref(),
                                    &prepared.summary.warnings,
                                    &error,
                                ));
                            }
                        };
                }
                _ if revision <= snapshot.index.revision => return Outcome::Stopped,
                _ => snapshot = snapshot.at_revision(revision),
            }
        }
        self.preparation.discard();
        Outcome::Stopped
    }
}
