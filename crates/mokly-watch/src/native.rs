//! Native directory observation extends exact inputs without replacing root observers.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use mokly_source_interface::tree::SourceTree;

use crate::backend::{DirectoryWatch, NotifyFactory, WatchFactory, is_directory};
use crate::error::Result;
use crate::event::{Event, Kind};
use crate::native_events::Receiver;
use crate::native_scan::Request;
use crate::observer::{Inbox, Observer};
use crate::plan::Plan;
use crate::{native_attachment, native_scan};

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

    fn update(&self, plan: &Plan, scan: bool) -> Result<()> {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if self.closed.load(Ordering::SeqCst) {
            return Ok(());
        }
        match state.as_mut().filter(|state| state.roots == plan.roots) {
            Some(state) => state.attach(self.tree.as_ref(), plan, scan, &self.inbox),
            None => {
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
                };
                replacement.attach(self.tree.as_ref(), plan, true, &self.inbox)?;
                *state = Some(replacement);
                Ok(())
            }
        }
    }
}

impl NativeObserver {
    /// Whether a watched directory was at or below `path`.
    fn watches(&self, path: &Path) -> bool {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.as_ref().is_some_and(|state| {
            let mut directories = state.directories.iter();
            directories.any(|directory| directory.starts_with(path))
        })
    }

    /// Attach a new watch for each watched directory at or below `path` with the next plan or scan.
    fn renew(&self, path: &Path) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(state) = state.as_mut() {
            let moved = state.directories.iter();
            let moved = moved.filter(|directory| directory.starts_with(path));
            state.replaced.extend(moved.cloned());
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
    fn attach(
        &mut self,
        tree: &dyn SourceTree,
        plan: &Plan,
        scan: bool,
        inbox: &Inbox,
    ) -> Result<()> {
        if scan {
            self.root_directories = native_scan::directories(tree, plan)?;
        }
        let targets = plan.targets();
        self.registrations.retain(|path, _| targets.contains(path));
        for path in targets {
            let request = Request::of(&path, plan);
            let known = self.registrations.get(&path);
            if scan || known.is_none_or(|(known, _)| *known != request) {
                let registered = request.directories(tree, plan);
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
        for (_, registered) in self.registrations.values() {
            directories.extend(registered.iter().cloned());
        }
        let advisory = self
            .directories
            .union(&directories)
            .filter(|path| !self.root_directories.contains(*path))
            .filter(|path| !path.starts_with(&plan.repository))
            .cloned()
            .collect();
        let mut add: BTreeSet<_> = directories
            .difference(&self.directories)
            .filter(|path| !tried.contains(*path))
            .cloned()
            .collect();
        let mut remove: BTreeSet<_> = self.directories.difference(&directories).cloned().collect();
        add.extend(self.replaced.intersection(&directories).cloned());
        remove.extend(self.replaced.iter().cloned());
        let attached =
            native_attachment::update(self.watcher.as_mut(), &add, &remove, &advisory, inbox)?;
        directories.retain(|path| self.directories.contains(path) && !add.contains(path));
        directories.extend(attached);
        self.directories = directories;
        self.replaced.clear();
        Ok(add)
    }
}

#[async_trait]
impl Observer for NativeObserver {
    fn replace(&self, plan: &Plan) -> Result<()> {
        self.update(plan, false)
    }
    fn rescan(&self, plan: &Plan) -> Result<()> {
        self.update(plan, true)
    }
    fn observes(&self, directory: &Path) -> bool {
        self.state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .as_ref()
            .is_some_and(|state| state.directories.contains(directory))
    }
    fn covers(&self, plan: &Plan) -> bool {
        let Ok(needed) = native_scan::directories(self.tree.as_ref(), plan) else {
            return false;
        };
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state
            .as_ref()
            .is_some_and(|state| needed.is_subset(&state.directories))
    }
    async fn changed(&self) {
        self.inbox.changed().await;
    }
    fn take(&self) -> Vec<Result<Event>> {
        let mut events = Vec::new();
        for result in self.inbox.take() {
            let mut event = match result {
                Ok(event) => event,
                Err(error) => {
                    events.push(Err(error));
                    continue;
                }
            };
            if event.kind == Kind::Modify {
                if !is_directory(self.tree.as_ref(), &event.path) {
                    event.kind = Kind::File;
                } else if !event.moved {
                    continue;
                }
            }
            let renames = matches!(event.kind, Kind::Rename | Kind::Directory);
            if event.kind == Kind::Rename {
                event.kind = if is_directory(self.tree.as_ref(), &event.path) {
                    Kind::Directory
                } else {
                    Kind::Membership
                };
            }
            // An atomic save also moves its path, and no folder is or was there.
            event.moved = event.moved
                && event.kind != Kind::Directory
                && (is_directory(self.tree.as_ref(), &event.path) || self.watches(&event.path));
            if event.moved || renames {
                self.renew(&event.path);
            }
            events.push(Ok(event));
        }
        events
    }
    fn replay(&self, events: Vec<Result<Event>>) {
        for event in events {
            self.inbox.send(event);
        }
    }
    fn close(&self) {
        self.closed.store(true, Ordering::SeqCst);
        *self.state.lock().unwrap_or_else(|error| error.into_inner()) = None;
        self.inbox.take();
    }
}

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
