//! The active watch, and what a failed stylesheet adds to it until the next good build.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::SystemTime;

use mokly_compare::locations::{Locations, SystemLocations};
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::dependencies::DirectoryDependency;
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::types::RenderGeneration;
use mokly_model::build_state::BuildDiagnostic;
use mokly_server::error::Result;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::event::{Event, Kind};
use mokly_watch::observer::Observer;
use mokly_watch::plan::{Plan, TemplateWays};

use crate::serve_main_loads::MainLoads;
use crate::serve_watch_attempts::Attempts;
use crate::serve_watch_dangling;
use crate::serve_watch_files::Observers;
use crate::serve_watch_folders;
use crate::serve_watch_moves::Moves;
use crate::serve_watch_plan::PlanRecord;
use crate::serve_watch_reports;
use crate::{serve_watch_limited, serve_watch_ways};

pub(super) struct State {
    /// The inputs of the adopted generation.
    pub(super) plan: Plan,
    pub(super) generation: Option<Arc<dyn RenderGeneration>>,
    pub(super) observer: Arc<dyn Observer>,
    pub(super) pending: BTreeSet<String>,
    pub(super) refresh: bool,
    /// A rebuild ended and no drain followed yet. So the next drain gives what came during it.
    pub(super) ended: bool,
    pub(super) failed: bool,
    pub(super) attempts: Attempts,
    pub(super) moves: Moves,
    pub(super) attach_reported: bool,
    pub(super) closed: bool,
    /// When the latest preparation began.
    pub(super) started: SystemTime,
    /// The inputs, plan, and targets of the adopted candidate.
    pub(super) record: Option<Arc<PlanRecord>>,
    /// The file states that the preparation of the adopted candidate read.
    pub(super) reads: Option<Arc<ReadStates>>,
    /// The lookups of the last failed stylesheet since the adopted candidate.
    pub(super) repairs: Option<Repairs>,
    /// The links to the folders of the template imports after the last failed rebuild.
    pub(super) ways: Option<TemplateWays>,
    /// The same links when the latest preparation began.
    pub(super) begun: TemplateWays,
    /// The inputs that each load of `main.*` changed itself.
    pub(super) main_loads: Arc<MainLoads>,
}

impl State {
    /// The state of a watch that `observer` starts for `plan`, before the first good build.
    pub(super) fn new(
        plan: Plan,
        observer: Arc<dyn Observer>,
        started: SystemTime,
        main_loads: Arc<MainLoads>,
    ) -> Self {
        Self {
            plan,
            generation: None,
            observer,
            pending: BTreeSet::new(),
            refresh: false,
            ended: false,
            failed: false,
            attempts: Attempts::default(),
            moves: Moves::default(),
            attach_reported: false,
            closed: false,
            started,
            record: None,
            reads: None,
            repairs: None,
            ways: None,
            begun: TemplateWays::new(),
            main_loads,
        }
    }

    /// A preparation begins at `now`.
    pub(super) fn begin(&mut self, now: SystemTime, files: &dyn Observers) {
        self.started = now;
        self.main_loads.watch(&self.plan);
        self.main_loads.begin(self.attempts.begin(now), files);
        self.moves.begin(now);
    }

    /// The plan that the observer follows now.
    pub(super) fn active_plan(&self) -> Plan {
        let mut plan = self.plan.clone();
        if let Some(repairs) = &self.repairs {
            repairs.extend(&mut plan);
        }
        if let Some(ways) = &self.ways {
            plan.follow_templates(ways);
        }
        plan
    }

    /// Whether the last failure left `path` as each of its runs does. Another run fails again.
    pub(super) fn repeats(&self, path: &Path) -> bool {
        (self.repairs.as_ref()).is_some_and(|repairs| repairs.reads.expected(path))
    }

    /// After a failure, each file event in a watched folder starts a rebuild. A folder that only
    /// `repairs` watch is left out: a failed plugin can write there, and each of its writes would
    /// start the next failure.
    pub(super) fn retry(&self) -> Option<Retry> {
        self.failed.then(|| Retry {
            adopted: self.plan.clone(),
            active: self.active_plan(),
        })
    }
}

/// A preparation begins. No read of the ways holds the state, because a folder can fail to answer.
pub(super) fn begin(state: &Mutex<State>, files: &dyn Observers) {
    let now = files.now();
    let plans = {
        let state = lock(state);
        let failed = state.repairs.is_some().then(|| state.active_plan());
        failed.into_iter().chain([state.plan.clone()])
    };
    let ways = |plan| serve_watch_ways::present_ways(&plan, files);
    let begun = plans.flat_map(ways).collect();
    let mut state = lock(state);
    state.begin(now, files);
    state.begun = begun;
}

/// Attach a new observer for `plan` while the active one still watches. The platform can limit the
/// watches of both together, so those that only template imports need make room, which the second
/// value tells. The next drain restores them when the active observer stays.
pub(super) fn attach(
    state: &Mutex<State>,
    files: &dyn Observers,
    plan: &Plan,
) -> Result<(Arc<dyn Observer>, bool)> {
    let attached = files.attach(plan);
    let (active, observer) = {
        let state = lock(state);
        (state.active_plan(), state.observer.clone())
    };
    if attached.is_ok() || !active.has_templates() {
        return Ok((attached?, false));
    }
    let attached = match observer.replace(&active.without_templates()) {
        Ok(()) => files.attach(plan),
        Err(_) => attached,
    };
    lock(state).refresh = true;
    Ok((attached?, true))
}

/// The events that start a rebuild only because the last one failed.
pub(super) struct Retry {
    adopted: Plan,
    active: Plan,
}

impl Retry {
    /// Whether `event` changes an input of the adopted candidate. A new path in a source root or
    /// beside an input is none, because a failed rebuild can create it.
    pub(super) fn adopted(&self, event: &Event) -> bool {
        self.adopted.requires(&event.path)
    }

    /// Whether the failure names the file of `event`.
    pub(super) fn named(&self, event: &Event) -> bool {
        self.active.requires(&event.path)
    }

    pub(super) fn accepts(&self, event: &Event) -> bool {
        matches!(event.kind, Kind::File | Kind::Membership)
            && !self.active.denied(&event.path, false)
            && !self.active.limits(&event.path)
            && event.path.parent().is_none_or(|directory| {
                !self.adopted.only_linked(directory)
                    && !self.adopted.only_template(directory)
                    && !self.active.only_template(directory)
                    && (self.adopted.attends(directory) || !self.active.covers(directory))
            })
    }
}

/// The watch paths of a failed stylesheet, and the cache locations that no plan admits.
pub(super) struct Repairs {
    inputs: WatchInputs,
    reported: BTreeSet<DirectoryDependency>,
    pub(super) reads: Arc<ReadStates>,
    /// The ways through the links that lead nowhere, and those to the reported folders.
    pub(super) ways: TemplateWays,
    cache_root: Option<PathBuf>,
    cache_namespace: Option<PathBuf>,
}

impl Repairs {
    fn new(lookups: &CompileLookups, repository: &Path, ways: TemplateWays) -> Self {
        Self {
            inputs: serve_watch_limited::inputs(lookups, repository),
            reported: lookups.reported.clone(),
            reads: lookups.reads.clone(),
            ways,
            cache_root: SystemLocations.cache_root().ok().flatten(),
            cache_namespace: SystemLocations.repository(repository).ok(),
        }
    }

    fn extend(&self, plan: &mut Plan) {
        plan.resolution(
            &self.inputs.files,
            &self.inputs.directories,
            &self.inputs.dependency_roots,
            self.cache_root.as_deref(),
            self.cache_namespace.as_deref(),
        );
        for folder in &self.reported {
            // The exact path of a folder stays when no plan can take its pattern.
            let _ = plan.directory(folder);
        }
        plan.block(&self.reads.blocked());
        plan.follow_templates(&self.ways);
    }
}

/// Keep the adopted plan after a failed rebuild. The lookups of a failed stylesheet replace those
/// of an earlier failure, and another failure keeps them. A lookup file that changed after its
/// read, in a directory without a watch, replays. So does a change in a reported folder, and the
/// first folder that took the place of one. A plugin can replace its folder in each run.
pub(super) fn failed(
    state: &Mutex<State>,
    lookups: Option<&CompileLookups>,
    failure: &[BuildDiagnostic],
    files: &dyn Observers,
) {
    {
        let now = files.now();
        let mut state = lock(state);
        state.failed = true;
        state.ended = true;
        state.attempts.fail(failure.to_vec(), now);
        state.moves.finish(now);
    }
    serve_watch_ways::failed(state, files);
    let Some(lookups) = lookups else { return };
    let repository = lock(state).plan.repository.clone();
    let mut ways = serve_watch_folders::ways(&lookups.reported, &repository, files);
    ways.extend(serve_watch_dangling::failed(lookups, &repository, files));
    let (plan, observer, started) = {
        let mut state = lock(state);
        let repairs = Repairs::new(lookups, &repository, ways);
        state.repairs = Some(repairs);
        (state.active_plan(), state.observer.clone(), state.started)
    };
    let observed = |path: &PathBuf| path.parent().is_some_and(|at| observer.observes(at));
    let unobserved: Vec<_> = lookups
        .inputs
        .files
        .iter()
        .map(|file| plan.repository.join(file))
        .filter(|path| plan.exact.contains_key(path) && !observed(path))
        .collect();
    let links = serve_watch_ways::unobserved(&plan, observer.as_ref());
    let folders = serve_watch_reports::unwatched(&lookups.reported, &plan, observer.as_ref());
    let watch = (&plan, observer.as_ref());
    let places = serve_watch_folders::unseen(&lookups.reported, watch, state, files);
    if observer.replace(&plan).is_err() {
        lock(state).refresh = true;
    }
    let replaced = serve_watch_folders::replaced(&places, started, state, files);
    let events: Vec<_> = unobserved
        .into_iter()
        .filter(|path| lookups.reads.changed(path))
        .map(|path| Event::new(path, Kind::File))
        .chain(serve_watch_reports::changed(
            &folders, &plan, started, files,
        ))
        .chain(replaced)
        .chain(serve_watch_ways::changed(&links, files))
        .map(Ok)
        .collect();
    if !events.is_empty() {
        observer.replay(events);
    }
}

pub(super) fn lock(state: &Mutex<State>) -> MutexGuard<'_, State> {
    state.lock().unwrap_or_else(|error| error.into_inner())
}
