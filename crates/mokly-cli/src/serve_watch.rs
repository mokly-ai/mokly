//! Watch candidates own root changes; resource attachment runs outside render tasks.

use std::collections::BTreeSet;
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use crate::serve_main_loads::MainLoads;
use crate::serve_watch_attempts::Attempts;
use crate::serve_watch_events;
use crate::serve_watch_files::{self, NativeObservers, Observers};
use crate::serve_watch_folders;
use crate::serve_watch_plan::{Coverage, PlanInputs, PlanRecord};
use crate::serve_watch_rules;
use crate::serve_watch_state::{self, State};
use async_trait::async_trait;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_cli::serve::PreparedServe;
use mokly_css::compile_lookups::CompileLookups;
use mokly_graph::resource_inputs::ResourceObserver;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::error::{InternalError, Result, ServerError};
use mokly_source_interface::tree::SourceTree;
use mokly_watch::event::Batch;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;
use tokio::sync::Notify;

use crate::serve_rebuild::RebuildReporter;

/// Owned notification future allows tests to control readiness without clocks.
pub type WatchWait = Pin<Box<dyn Future<Output = ()> + Send>>;

#[cfg_attr(test, unimock::unimock(api = WatchInputsMock))]
#[async_trait]
pub(super) trait WatchInputs: Send + Sync {
    /// Record that a preparation starts now, before it reads any input.
    fn begin(&self);
    /// Build the watch candidate of `prepared`. After a successful rebuild and observer
    /// update, equal plan inputs reuse the adopted plan and observer without attaching.
    fn candidate(&self, prepared: &PreparedServe) -> Result<CandidateWatch>;
    fn recheck(&self, candidate: &mut CandidateWatch, prepared: &PreparedServe) -> Result<()>;
    fn adopt(self: Arc<Self>, candidate: CandidateWatch, prepared: &PreparedServe);
    async fn drain(&self, batch: &mut Batch, reporter: Arc<dyn RebuildReporter>) -> bool;
    fn changed(&self) -> WatchWait;
    async fn stop(&self) -> Result<()>;
    /// Keep the last good inputs, and watch what can repair a failed stylesheet. `failure` is
    /// the text of the failure.
    fn failed(&self, lookups: Option<&CompileLookups>, failure: &[BuildDiagnostic]);
    fn plan(&self) -> Plan;
}

pub(super) struct WatchedInputs {
    factory: Arc<dyn Observers>,
    pub(super) state: Arc<Mutex<State>>,
    ready: Arc<Notify>,
}
/// Prepared observer state exposed inside this private module for generated mocks.
pub struct CandidateWatch {
    pub(super) observer: Arc<dyn Observer>,
    /// The new roots reach a directory that the active observer did not watch.
    pub(super) recheck: bool,
    /// The plan of the candidate, with the inputs and the targets that a later candidate
    /// with equal inputs reuses.
    pub(super) record: Arc<PlanRecord>,
}

impl WatchedInputs {
    pub(super) fn new(
        tree: Arc<dyn SourceTree>,
        config: &ResolvedConfig,
        loads: Arc<MainLoads>,
    ) -> Result<Self> {
        let factory: Arc<dyn Observers> = Arc::new(NativeObservers(tree));
        let mut plan = watch_result(Plan::new(config, &[], &[], &BTreeSet::new()))?;
        plan.link_rules(&serve_watch_rules::links(config, factory.as_ref()));
        let observer = factory.attach(&plan)?;
        let started = factory.now();
        Ok(Self {
            factory,
            state: Arc::new(Mutex::new(State::new(plan, observer, started, loads))),
            ready: Arc::new(Notify::new()),
        })
    }

    /// The inputs of the plan of `prepared`.
    fn inputs<'p>(&self, prepared: &'p PreparedServe) -> PlanInputs<'p> {
        serve_watch_folders::inputs(prepared, &self.state, self.factory.as_ref())
    }

    /// Replay a change for each unobserved input that changed since the preparation began.
    fn replay(&self, observer: &Arc<dyn Observer>, coverage: &Coverage<'_>) {
        let loads = serve_watch_state::lock(&self.state).main_loads.clone();
        let started = serve_watch_state::lock(&self.state).started;
        let mut events = loads.unwatched(coverage);
        if !coverage.is_complete() {
            let files = self.factory.as_ref();
            events.extend(serve_watch_files::changed(coverage, started, files));
        }
        if !events.is_empty() {
            observer.replay(events);
        }
    }
}

#[async_trait]
impl WatchInputs for WatchedInputs {
    fn begin(&self) {
        serve_watch_state::begin(&self.state, self.factory.as_ref());
    }
    fn candidate(&self, prepared: &PreparedServe) -> Result<CandidateWatch> {
        let (recorded, active) = {
            let current = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let settled = !current.failed && !current.attach_reported;
            (
                current.record.clone().filter(|_| settled),
                current.observer.clone(),
            )
        };
        let inputs = self.inputs(prepared);
        if let Some(record) = recorded.filter(|record| record.matches(&inputs)) {
            self.replay(&active, &record.coverage(active.as_ref(), prepared));
            return Ok(record.candidate(active, false));
        }
        let record = Arc::new(PlanRecord::new(inputs)?);
        let (changed, old, previous) = {
            let current = self.state.lock().unwrap_or_else(|e| e.into_inner());
            (
                !current.plan.same_roots(&record.plan),
                current.observer.clone(),
                current.active_plan(),
            )
        };
        let mut coverage = record.coverage(old.as_ref(), prepared);
        if changed {
            let files = self.factory.as_ref();
            let (observer, spared) = serve_watch_state::attach(&self.state, files, &record.plan)?;
            if spared {
                coverage = record.coverage(old.as_ref(), prepared);
            }
            let recheck = !old.covers(&record.plan);
            if !recheck {
                self.replay(&observer, &coverage);
            }
            return Ok(record.candidate(observer, recheck));
        }
        let mut attachment = record.plan.clone();
        attachment.extend_required(&previous);
        watch_result(old.replace(&attachment))?;
        self.replay(&old, &coverage);
        Ok(record.candidate(old, false))
    }
    fn recheck(&self, candidate: &mut CandidateWatch, prepared: &PreparedServe) -> Result<()> {
        let record = Arc::new(PlanRecord::new(self.inputs(prepared))?);
        let coverage = record.coverage(candidate.observer.as_ref(), prepared);
        watch_result(candidate.observer.replace(&record.plan))?;
        self.replay(&candidate.observer, &coverage);
        candidate.record = record;
        Ok(())
    }
    fn adopt(self: Arc<Self>, candidate: CandidateWatch, prepared: &PreparedServe) {
        let old = {
            let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if state.closed {
                return;
            }
            let old = (!Arc::ptr_eq(&state.observer, &candidate.observer))
                .then(|| state.observer.clone());
            if let Some(old) = &old {
                candidate.observer.replay(old.take());
            }
            state.plan = candidate.record.plan.clone();
            state.observer = candidate.observer;
            (state.record, state.reads) = (Some(candidate.record), prepared.read_states.clone());
            state.generation = Some(prepared.generation.clone());
            state.failed = false;
            state.attempts = Attempts::default();
            state.moves.end(self.factory.now());
            state.repairs = None;
            state.ways = None;
            state.attach_reported = false;
            state.refresh = true;
            state.ended = true;
            let observer: Arc<dyn ResourceObserver> = self.clone();
            prepared
                .generation
                .observe_resources(Arc::downgrade(&observer));
            state.pending.extend(prepared.generation.watch_files());
            old
        };
        if let Some(old) = old {
            old.close();
        }
        self.ready.notify_one();
    }
    async fn drain(&self, batch: &mut Batch, reporter: Arc<dyn RebuildReporter>) -> bool {
        let (state, files) = (self.state.clone(), self.factory.clone());
        let drain = move || serve_watch_events::drain(state, files.as_ref());
        let result = tokio::task::spawn_blocking(drain).await;
        let (accepted, errors, rescan) = match result {
            Ok(result) => result,
            Err(source) => {
                reporter
                    .server_failure(&[], &ServerError::Internal(InternalError::Task { source }));
                return false;
            }
        };
        if rescan {
            reporter.watcher_rescan();
        }
        let changed = !accepted.is_empty();
        for (event, action) in accepted {
            batch.insert(event, action);
        }
        for error in errors {
            reporter.server_failure(&[], &error);
        }
        changed
    }
    fn changed(&self) -> WatchWait {
        let state = self.state.clone();
        let notifier = self.ready.clone();
        Box::pin(async move {
            let ready = notifier.notified();
            let observer = {
                let state = state.lock().unwrap_or_else(|e| e.into_inner());
                if !state.pending.is_empty() || state.refresh {
                    return;
                }
                state.observer.clone()
            };
            tokio::select! { () = ready => {}, () = observer.changed() => {} }
        })
    }
    async fn stop(&self) -> Result<()> {
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        state.closed = true;
        state.observer.close();
        state.generation = None;
        state.pending.clear();
        Ok(())
    }
    fn failed(&self, lookups: Option<&CompileLookups>, failure: &[BuildDiagnostic]) {
        serve_watch_state::failed(&self.state, lookups, failure, self.factory.as_ref());
    }
    fn plan(&self) -> Plan {
        serve_watch_state::lock(&self.state).plan.clone()
    }
}

pub(super) fn failure(source: mokly_watch::error::Error) -> ServerError {
    ServerError::Internal(InternalError::Provider {
        source: Box::new(source),
    })
}
pub(super) fn watch_result<T>(result: mokly_watch::error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(failure(source)),
    }
}

impl ResourceObserver for WatchedInputs {
    fn observe(&self, generation: &str, path: &str) {
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        if !state.closed
            && state
                .generation
                .as_ref()
                .is_some_and(|active| active.generation_key() == generation)
            && state.pending.insert(path.into())
        {
            self.ready.notify_one();
        }
    }
}

#[cfg(test)]
#[path = "_tests_/serve_watch_tests.rs"]
pub(crate) mod serve_watch_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_coverage_tests.rs"]
pub(crate) mod serve_watch_coverage_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_stale_tests.rs"]
pub(crate) mod serve_watch_stale_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_states_tests.rs"]
mod serve_watch_states_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_resolution_tests.rs"]
mod serve_watch_resolution_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_state_tests.rs"]
pub(crate) mod serve_watch_state_tests;
