//! Native directory observation extends exact inputs without replacing root observers.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use mokly_source_interface::tree::SourceTree;

use crate::backend::{DirectoryWatch, NotifyFactory, WatchFactory};
use crate::error::Result;
use crate::event::Event;
use crate::native_attachment::Attachment;
use crate::native_events::Receiver;
use crate::native_scan::{self, Request};
use crate::observer::{Inbox, Observer};
use crate::plan::Plan;

mod events;
mod moves;

use moves::{Recovered, Scan};

/// Composition root for the platform observer and injected source reader.
pub struct NativeObserver {
    closed: AtomicBool,
    tree: Arc<dyn SourceTree>,
    factory: Arc<dyn WatchFactory>,
    inbox: Arc<Inbox>,
    state: Mutex<Option<State>>,
}

struct State {
    watcher: Box<dyn DirectoryWatch>,
    roots: BTreeSet<PathBuf>,
    root_directories: BTreeSet<PathBuf>,
    registrations: BTreeMap<PathBuf, (Request, BTreeSet<PathBuf>)>,
    directories: BTreeSet<PathBuf>,
    replaced: BTreeSet<PathBuf>,
    /// Those of `replaced` whose move the platform names.
    named: BTreeSet<PathBuf>,
    recovered: Recovered,
    own_roots: BTreeSet<PathBuf>,
    attachment: Attachment,
}

impl NativeObserver {
    /// Attach synchronously before consumer JavaScript evaluates.
    pub fn new(tree: Arc<dyn SourceTree>, plan: &Plan) -> Result<Self> {
        Self::with_factory(tree.clone(), plan, Arc::new(NotifyFactory { tree }))
    }

    /// Inject native registrations for captured-target and event-order tests.
    pub fn with_factory(
        tree: Arc<dyn SourceTree>,
        plan: &Plan,
        factory: Arc<dyn WatchFactory>,
    ) -> Result<Self> {
        let observer = Self {
            closed: AtomicBool::new(false),
            tree,
            factory,
            inbox: Arc::new(Inbox::default()),
            state: Mutex::new(None),
        };
        observer.rescan(plan)?;
        Ok(observer)
    }

    fn update(&self, plan: &Plan, scan: Scan) -> Result<()> {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if self.closed.load(Ordering::SeqCst) {
            return Ok(());
        }
        match state.as_mut().filter(|state| state.roots == plan.roots) {
            Some(state) => state.attach(self.tree.as_ref(), plan, scan, &self.inbox),
            None => {
                let refused = state.as_ref().map(|last| last.attachment.clone());
                let refused = refused.unwrap_or_default();
                let watcher = self.factory.create(Arc::new(Receiver {
                    repository: plan.repository.clone(),
                    inbox: self.inbox.clone(),
                    warned: AtomicBool::new(false),
                }))?;
                let mut replacement = State {
                    watcher,
                    roots: plan.roots.clone(),
                    root_directories: BTreeSet::new(),
                    registrations: BTreeMap::new(),
                    directories: BTreeSet::new(),
                    replaced: BTreeSet::new(),
                    named: BTreeSet::new(),
                    recovered: Recovered::default(),
                    own_roots: plan.own_roots().cloned().collect(),
                    attachment: refused,
                };
                replacement.attach(self.tree.as_ref(), plan, Scan::Named, &self.inbox)?;
                let last = state.as_ref();
                if let Some(last) = last.filter(|last| last.own_roots == replacement.own_roots) {
                    replacement.follow(last, scan);
                }
                *state = Some(replacement);
                Ok(())
            }
        }
    }
}

impl State {
    /// Register the directories that the plan needs. A directory can appear after its check and
    /// before the registration of its parent, which then reports nothing. So another check
    /// below the additions follows each registration, until no directory is new. A link can also
    /// replace a directory in that time, and the registration follows it. A batch of its own then
    /// removes that watch and its events, also when a later check fails. A directory that is back
    /// by then gets one more registration.
    fn attach_all(
        &mut self,
        tree: &dyn SourceTree,
        plan: &Plan,
        scan: bool,
        inbox: &Inbox,
        own: &mut BTreeSet<PathBuf>,
    ) -> Result<()> {
        if scan {
            self.root_directories = native_scan::directories(tree, plan)?;
        }
        let targets = plan.targets();
        self.registrations.retain(|path, _| targets.contains(path));
        for path in targets {
            let request = Request::of(&path, plan);
            let known = self.registrations.get(&path);
            let new = known.is_none_or(|(known, _)| *known != request);
            if scan || new {
                let registered = request.directories(tree, plan);
                if new {
                    own.extend(registered.iter().cloned());
                }
                self.registrations.insert(path, (request, registered));
            }
        }
        let renewed = self.replaced.clone();
        let mut tried = BTreeSet::new();
        let mut rejected = BTreeSet::new();
        loop {
            let added = self.register(plan, &tried, inbox)?;
            let redirected = native_scan::redirected(tree, plan, &added);
            tried.extend(&added - &(&redirected - &rejected));
            if !redirected.is_empty() {
                self.root_directories
                    .retain(|path| !redirected.contains(path));
                for (_, registered) in self.registrations.values_mut() {
                    registered.retain(|path| !redirected.contains(path));
                }
                self.register(plan, &tried, inbox)?;
                // An earlier watch of a renewed directory can have reported a real change.
                inbox.forget(&(&redirected - &renewed), &self.directories);
                rejected.extend(redirected);
            }
            let mut found = native_scan::extend(tree, plan, &added, &mut self.root_directories)?;
            for (request, registered) in self.registrations.values_mut() {
                if request.unsettled(registered, &added) {
                    let current = request.directories(tree, plan);
                    found |= current != *registered;
                    *registered = current;
                }
            }
            if !found {
                return Ok(());
            }
        }
    }

    /// Update the watcher one time. Return the additions, without the directories in `tried`.
    fn register(
        &mut self,
        plan: &Plan,
        tried: &BTreeSet<PathBuf>,
        inbox: &Inbox,
    ) -> Result<BTreeSet<PathBuf>> {
        let mut directories = self.root_directories.clone();
        let mut needed = directories.clone();
        for (target, (_, registered)) in &self.registrations {
            directories.extend(registered.iter().cloned());
            let spares = |path: &&PathBuf| plan.spares(target, path);
            needed.extend(registered.iter().filter(|path| !spares(path)).cloned());
        }
        let advisory = self
            .directories
            .union(&directories)
            .filter(|path| !self.root_directories.contains(*path))
            .filter(|path| !path.starts_with(&plan.repository) || !needed.contains(*path))
            .cloned()
            .collect();
        let mut add: BTreeSet<_> = directories
            .difference(&self.directories)
            .filter(|path| !tried.contains(*path))
            .cloned()
            .collect();
        let mut remove: BTreeSet<_> = self.directories.difference(&directories).cloned().collect();
        let renewed: BTreeSet<_> = self.replaced.intersection(&directories).cloned().collect();
        self.renew(&renewed);
        add.extend(renewed);
        remove.extend(self.replaced.iter().cloned());
        let attached = self.attachment.update(
            self.watcher.as_mut(),
            [&add, &remove, &advisory],
            &mut self.directories,
            inbox,
        )?;
        directories.retain(|path| self.directories.contains(path) && !add.contains(path));
        directories.extend(attached);
        self.directories = directories;
        self.replaced.clear();
        self.named.clear();
        Ok(add)
    }
}

#[async_trait]
impl Observer for NativeObserver {
    fn replace(&self, plan: &Plan) -> Result<()> {
        self.update(plan, Scan::Targets)
    }
    fn rescan(&self, plan: &Plan) -> Result<()> {
        self.update(plan, Scan::Named)
    }
    fn recover(&self, plan: &Plan) -> Result<()> {
        self.update(plan, Scan::Recovery)
    }
    fn observes(&self, directory: &Path) -> bool {
        self.state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .as_ref()
            .is_some_and(|state| state.observes(directory))
    }
    fn covers(&self, plan: &Plan) -> bool {
        let Ok(needed) = native_scan::directories(self.tree.as_ref(), plan) else {
            return false;
        };
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state
            .as_ref()
            .is_some_and(|state| needed.iter().all(|path| state.observes(path)))
    }
    fn missing(&self, plan: &Plan) -> BTreeSet<PathBuf> {
        let mut needed = native_scan::directories(self.tree.as_ref(), plan).unwrap_or_default();
        needed.retain(|path| !self.observes(path));
        needed
    }
    async fn changed(&self) {
        self.inbox.changed().await;
    }
    fn take(&self) -> Vec<Result<Event>> {
        let recovered = self.recovered();
        let events = self.inbox.take().into_iter();
        events
            .filter_map(|event| {
                event
                    .map(|event| self.resolve(event, &recovered))
                    .transpose()
            })
            .collect()
    }
    fn replay(&self, events: Vec<Result<Event>>) {
        for event in events {
            self.inbox.send(event.map(Event::replayed));
        }
    }
    fn close(&self) {
        self.closed.store(true, Ordering::SeqCst);
        *self.state.lock().unwrap_or_else(|error| error.into_inner()) = None;
        self.inbox.take();
    }
}

#[cfg(test)]
#[path = "_tests_/native_recovered_tests.rs"]
mod native_recovered_tests;

#[cfg(test)]
#[path = "_tests_/native_registration_tests.rs"]
mod native_registration_tests;

#[cfg(test)]
#[path = "_tests_/native_recovery_tests.rs"]
mod native_recovery_tests;

#[cfg(test)]
#[path = "_tests_/native_coverage_tests.rs"]
mod native_coverage_tests;

#[cfg(test)]
#[path = "_tests_/native_dependency_tests.rs"]
mod native_dependency_tests;

#[cfg(test)]
#[path = "_tests_/native_late_scan_tests.rs"]
mod native_late_scan_tests;
