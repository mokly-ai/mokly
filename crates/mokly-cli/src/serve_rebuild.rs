//! Serialized manual rebuilds prepare off-thread and publish one complete revision.

use std::future::{Future, pending};
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use mokly_catalogue::diagnostic::Warning;
use mokly_cli::build::{BuildError, BuildSummary};
use mokly_cli::grammar::Common;
use mokly_cli::serve::ServePreparation;
use mokly_graph::write_activity::WriteActivity;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::error::{InternalError, Result, ServerError};
use mokly_server::publication::{PublicationWriter, Publications};
use mokly_server::rebuilds::{MemoryRebuilds, RebuildResult, Rebuilds};
use mokly_watch::event::{Action, Batch};
use tokio::sync::mpsc;

use crate::serve_candidates::CandidateWork;
use crate::serve_debounce;
use crate::serve_rebuild_action::Outcome;
use crate::serve_state::ServeStateFactory;
use crate::serve_warnings::WarningScopes;
use crate::serve_watch::WatchInputs;

#[cfg_attr(test, unimock::unimock(api = RebuildReporterMock))]
/// Terminal boundary for manual and watched action results.
pub trait RebuildReporter: Send + Sync {
    /// Report native event loss once while keeping the accepted catalogue available.
    fn watcher_rescan(&self);
    /// Report a completed manual action without observation.
    fn completed(&self, summary: &BuildSummary, elapsed: Duration);
    /// Report a completed watched action with its coalesced paths.
    fn watched(
        &self,
        batch: &Batch,
        repository: &Path,
        summary: Option<&BuildSummary>,
        elapsed: Duration,
    );
    /// Flush attempt warnings before the watched catalogue failure.
    fn watched_catalogue_failure(
        &self,
        batch: &Batch,
        repository: &Path,
        warnings: &[Warning],
        error: &BuildError,
    ) {
        self.watched(batch, repository, None, Duration::ZERO);
        self.catalogue_failure(warnings, error);
    }
    /// Report attachment or projection failure with the watched action line.
    fn watched_server_failure(
        &self,
        batch: &Batch,
        repository: &Path,
        warnings: &[Warning],
        error: &ServerError,
    ) {
        self.watched(batch, repository, None, Duration::ZERO);
        self.server_failure(warnings, error);
    }
    /// Report a failed preparation while retaining the accepted state.
    fn catalogue_failure(&self, warnings: &[Warning], error: &BuildError);
    /// Report a transport or observer failure.
    fn server_failure(&self, warnings: &[Warning], error: &ServerError);
    /// The errors of a failed preparation as plain mode prints them, for the build state.
    fn catalogue_diagnostics(&self, error: &BuildError) -> Vec<BuildDiagnostic>;
    /// The errors of a failed projection or adoption as plain mode prints them, for the
    /// build state.
    fn server_diagnostics(&self, error: &ServerError) -> Vec<BuildDiagnostic>;
}

/// The only sender of rebuild requests: the `r` shortcut and a render that found a
/// changed source. Each request counts in the rebuild record before the rebuild loop can
/// take it, so the build state never shows an idle queue while a request waits.
#[derive(Clone)]
pub(super) struct RebuildRequests {
    sender: mpsc::Sender<()>,
    rebuilds: Arc<dyn Rebuilds>,
}

impl RebuildRequests {
    pub(super) fn new(sender: mpsc::Sender<()>, rebuilds: Arc<dyn Rebuilds>) -> Self {
        Self { sender, rebuilds }
    }

    /// Count one request, then queue it. A full queue already holds a request that the
    /// loop has not taken, and that request covers this one.
    pub(super) fn request(&self) {
        self.rebuilds.requested();
        let _ = self.sender.try_send(());
    }
}

/// The rebuild queue of one Serve process: the request sender, the receiver of the
/// rebuild loop, and the rebuild record that both write and the build state route reads.
pub(super) fn queue() -> (RebuildRequests, mpsc::Receiver<()>, Arc<dyn Rebuilds>) {
    let rebuilds: Arc<dyn Rebuilds> = Arc::new(MemoryRebuilds::default());
    let (sender, receiver) = mpsc::channel(1);
    (
        RebuildRequests::new(sender, rebuilds.clone()),
        receiver,
        rebuilds,
    )
}

#[derive(Clone)]
pub(super) struct ManualRebuilds {
    pub(super) activity: Option<Arc<dyn WriteActivity>>,
    pub(super) warnings: Arc<dyn WarningScopes>,
    pub(super) watching: Option<Arc<dyn WatchInputs>>,
    pub(super) candidates: Arc<dyn CandidateWork>,
    pub(super) preparation: Arc<dyn ServePreparation>,
    pub(super) states: Arc<dyn ServeStateFactory>,
    pub(super) publications: Arc<dyn Publications>,
    pub(super) writer: Arc<dyn PublicationWriter>,
    pub(super) reporter: Arc<dyn RebuildReporter>,
    /// The record of each rebuild, which the build state route reports.
    pub(super) rebuilds: Arc<dyn Rebuilds>,
    pub(super) cwd: PathBuf,
    pub(super) options: Common,
}

pub(super) type Serving<'a> = Pin<Box<dyn Future<Output = Result<()>> + Send + 'a>>;

#[async_trait]
pub(super) trait ServeActions: Send + Sync {
    async fn run(&self, serving: Serving<'_>, requests: mpsc::Receiver<()>) -> Result<()>;
}

#[async_trait]
impl ServeActions for ManualRebuilds {
    async fn run(&self, mut serving: Serving<'_>, mut requests: mpsc::Receiver<()>) -> Result<()> {
        let mut batch = Batch::default();
        loop {
            while batch.action.is_none() {
                tokio::select! {
                    result = &mut serving => return result,
                    Some(()) = requests.recv() => batch.rebuild(),
                    () = async { match &self.watching { Some(watch) => watch.changed().await, None => pending().await } } => {
                        if let Some(watch) = &self.watching { watch.drain(&mut batch, self.reporter.clone()).await; }
                    }
                }
            }
            self.rebuilds.waiting();
            let activity = self.activity.as_ref().map(|activity| activity.enter());
            if let Some(watch) = &self.watching
                && let Some(result) = serve_debounce::settle(
                    watch.clone(),
                    &mut batch,
                    self.reporter.clone(),
                    &mut requests,
                    &mut serving,
                )
                .await
            {
                return result;
            }
            let Some(permit) = self.candidates.enter() else {
                batch = Batch::default();
                continue;
            };
            self.rebuilds.running();
            let attempt = if batch.action == Some(Action::Reload) {
                self.warnings.current()
            } else {
                self.warnings.begin()
            };
            let started = Instant::now();
            let action = self.clone();
            let action_batch = batch.clone();
            let producer = attempt.clone();
            let mut candidate = tokio::task::spawn_blocking(move || {
                let _activity = activity;
                let _candidate = permit;
                let span = tracing::info_span!(
                    "watch.action",
                    action = action_batch
                        .action
                        .map_or("rebuild", |action| action.label()),
                    status = "ok"
                );
                span.in_scope(|| {
                    let result = action.rebuild(&action_batch, producer);
                    if !matches!(result, Outcome::Adopted(_)) {
                        tracing::Span::current().record("status", "error");
                    }
                    result
                })
            });
            let result = tokio::select! {
                result = &mut serving => { let _ = candidate.await; return result; },
                result = &mut candidate => result,
            };
            let finished = match result {
                Ok(Outcome::Adopted(summary)) => {
                    attempt.finish(&summary.warnings, false, &|warnings| {
                        let summary = BuildSummary {
                            warnings: warnings.to_vec(),
                            ..summary.clone()
                        };
                        if let Some(watch) = &self.watching {
                            self.reporter.watched(
                                &batch,
                                &watch.plan().repository,
                                Some(&summary),
                                started.elapsed(),
                            );
                        } else {
                            self.reporter.completed(&summary, started.elapsed());
                        }
                    });
                    Some(RebuildResult::Succeeded)
                }
                Ok(Outcome::Failed(diagnostics)) => Some(RebuildResult::Failed(diagnostics)),
                Ok(Outcome::Stopped) => None,
                Err(source) => Some(RebuildResult::Failed(self.failed_server(
                    &batch,
                    attempt.as_ref(),
                    &[],
                    &ServerError::Internal(InternalError::Task { source }),
                ))),
            };
            batch = self.arrived(&mut requests).await;
            if let Some(finished) = finished {
                self.rebuilds.finished(finished, batch.action.is_some());
            }
        }
    }
}

impl ManualRebuilds {
    /// Take the watch changes and the rebuild requests that arrived while a rebuild ran,
    /// before its record ends, so that the record goes from that rebuild straight to the
    /// next one.
    async fn arrived(&self, requests: &mut mpsc::Receiver<()>) -> Batch {
        let mut batch = Batch::default();
        if let Some(watch) = &self.watching {
            watch.drain(&mut batch, self.reporter.clone()).await;
        }
        if requests.try_recv().is_ok() {
            batch.rebuild();
        }
        batch
    }
}

#[cfg(test)]
#[path = "_tests_/serve_rebuild_tests.rs"]
pub(crate) mod serve_rebuild_tests;

#[cfg(test)]
#[path = "_tests_/serve_activity_tests.rs"]
mod serve_activity_tests;

#[cfg(test)]
#[path = "_tests_/serve_burst_tests.rs"]
mod serve_burst_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_burst_tests.rs"]
mod serve_watch_burst_tests;

#[cfg(test)]
#[path = "_tests_/rebuild_warning_tests.rs"]
mod rebuild_warning_tests;

#[cfg(test)]
#[path = "_tests_/serve_rebuild_record_tests.rs"]
mod serve_rebuild_record_tests;
