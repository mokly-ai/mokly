//! The watches of folders that moved, and what gives them.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_source_interface::tree::SourceTree;

use crate::error::Result;
use crate::event::Source;
use crate::observer::Inbox;
use crate::plan::Plan;

use super::{NativeObserver, State};

/// Why an update looks for directories.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Scan {
    /// It does not. It registers the new targets of a plan only.
    Targets,
    /// The platform named a change.
    Named,
    /// A later change hid a move.
    Recovery,
}

/// The watched directories whose events exist only because a hidden move is recovered.
///
/// A plugin can move a folder in one compile and write in it in each later one. Without the
/// recovery, the caller sees none of these writes and settles. So it must know them.
#[derive(Clone, Default)]
pub(super) struct Recovered {
    /// Another directory took the place. A named move there or above renews such a watch.
    replaced: BTreeSet<PathBuf>,
    /// Only a scan for a hidden move found the directory. The next named scan finds it too.
    found: BTreeSet<PathBuf>,
}

impl Recovered {
    /// What gives an event at `path`. The watch of a directory names its entries.
    pub(super) fn source(&self, path: &Path) -> Source {
        let folder = path.parent();
        let only = |folder| self.replaced.contains(folder) || self.found.contains(folder);
        if folder.is_some_and(only) {
            Source::Recovered
        } else {
            Source::Named
        }
    }
}

impl NativeObserver {
    pub(super) fn recovered(&self) -> Recovered {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let state = state.as_ref();
        state.map_or_else(Recovered::default, |state| state.recovered.clone())
    }

    /// Whether a directory at or below `path` has a watch.
    pub(super) fn below(&self, path: &Path) -> bool {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let mut directories = state.iter().flat_map(|state| &state.directories);
        directories.any(|directory| directory.starts_with(path))
    }

    /// Attach a new watch for each watched directory at or below `path` with the next plan or scan.
    /// `named` tells whether the platform names the move.
    pub(super) fn renew(&self, path: &Path, named: bool) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(state) = state.as_mut() {
            let moved = state.directories.iter();
            let moved = moved.filter(|directory| directory.starts_with(path));
            let moved: Vec<_> = moved.cloned().collect();
            if named {
                state.named.extend(moved.iter().cloned());
            }
            state.replaced.extend(moved);
        }
    }
}

impl State {
    /// Attach the directories of `plan`, and note what gives the watch of each new one.
    pub(super) fn attach(
        &mut self,
        tree: &dyn SourceTree,
        plan: &Plan,
        scan: Scan,
        inbox: &Inbox,
    ) -> Result<()> {
        let before = self.directories.clone();
        let mut own = BTreeSet::new();
        let attached = self.attach_all(tree, plan, scan != Scan::Targets, inbox, &mut own);
        // A failed scan can still find a directory, but it gives no other one a named watch.
        if attached.is_ok() || scan == Scan::Recovery {
            self.scanned(scan, &before, &own);
        }
        attached
    }

    /// Whether `directory` has a watch that needs no scan for a hidden move.
    pub(super) fn observes(&self, directory: &Path) -> bool {
        self.directories.contains(directory) && !self.recovered.found.contains(directory)
    }

    /// `recovered` after a new watch of each of `renewed`, which this state watched before.
    fn renewed<'d>(
        &self,
        mut recovered: Recovered,
        renewed: impl Iterator<Item = &'d PathBuf>,
    ) -> Recovered {
        for directory in renewed {
            if self.named.contains(directory) {
                recovered.replaced.remove(directory);
            } else if self.observes(directory) && !self.watcher.current(directory) {
                recovered.replaced.insert(directory.clone());
            }
        }
        recovered
    }

    /// Note what gives the next watch of each of `directories`, which moved.
    pub(super) fn renew(&mut self, directories: &BTreeSet<PathBuf>) {
        self.recovered = self.renewed(self.recovered.clone(), directories.iter());
    }

    /// Note what gave the watches that `before` does not hold. `targets` are the directories of
    /// new targets, which need no scan.
    fn scanned(&mut self, scan: Scan, before: &BTreeSet<PathBuf>, targets: &BTreeSet<PathBuf>) {
        match scan {
            Scan::Named => {
                self.recovered.found.clear();
                let directories = &self.directories;
                let replaced = &mut self.recovered.replaced;
                replaced.retain(|directory| directories.contains(directory));
            }
            Scan::Recovery => {
                let found = self.directories.difference(before);
                self.recovered.found.extend(found.cloned());
            }
            Scan::Targets => {}
        }
        self.recovered.found.retain(|path| !targets.contains(path));
    }

    /// Take over from `last`, whose roots differ only in the real folders behind rule links. Such a
    /// link can get a new target in each rebuild, and the platform names only some of them.
    pub(super) fn follow(&mut self, last: &Self, scan: Scan) {
        let both = self.directories.intersection(&last.directories);
        self.recovered = last.renewed(last.recovered.clone(), both);
        let known = |path: &PathBuf, request| {
            let last = last.registrations.get(path);
            last.is_some_and(|(last, _)| last == request)
        };
        let targets = self.registrations.iter();
        let targets = targets.filter(|(path, (request, _))| !known(path, request));
        let targets = targets.flat_map(|(_, (_, registered))| registered.iter().cloned());
        let targets = targets.collect();
        let scan = if scan == Scan::Named {
            scan
        } else {
            Scan::Recovery
        };
        self.scanned(scan, &last.directories, &targets);
    }
}
