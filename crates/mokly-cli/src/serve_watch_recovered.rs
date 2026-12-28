//! The folders whose watch only a hidden or a linked move gave back.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_watch::event::{Event, Kind};
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

/// The watched folders that show writes which the named moves alone would not show.
///
/// A plugin can move a folder in one compile and write in it in each later one. Without the new
/// watch, Serve sees none of these writes and settles. So such a write counts once during the
/// rebuilds. This ends when a named move or a scan would give the folder its watch anyway.
#[derive(Default)]
pub(super) struct Recovered {
    /// Another folder took the place. Only a named move there or above gives a new watch.
    replaced: BTreeSet<PathBuf>,
    /// The folder is new. The next scan for a named move watches it, and so does its use.
    early: BTreeSet<PathBuf>,
}

impl Recovered {
    /// Whether only such a watch gives `event`. The watch of a folder names its entries.
    pub(super) fn shows(&self, plan: &Plan, event: &Event) -> bool {
        event.path.parent().is_some_and(|folder| {
            self.replaced.contains(folder)
                || self.early.contains(folder) && !plan.ancestors.contains_key(folder)
        })
    }
}

/// What the events of one drain do to the watches.
#[derive(Default)]
pub(super) struct Changes {
    /// The folders at a named move.
    named: Vec<PathBuf>,
    /// The watched folders that a hidden or a linked move during a rebuild replaced.
    replaced: BTreeSet<PathBuf>,
    /// Whether an event asks for a scan.
    pub(super) scan: bool,
    /// Whether an event that needs no recovery asks for one.
    ordinary: bool,
}

impl Changes {
    /// Read `event` as it came. `recovered` tells whether only a recovered watch gives it.
    pub(super) fn read(&mut self, plan: &Plan, event: &Event, recovered: bool) {
        let place = plan.ancestors.contains_key(&event.path) || plan.roots.contains(&event.path);
        self.scan |= event.moved || event.kind == Kind::Directory || place;
        let linked = |path: &Path| plan.only_linked(path);
        if recovered || event.kind == Kind::Modify || event.path.parent().is_some_and(linked) {
            return;
        }
        self.ordinary |= event.kind == Kind::Directory || place && !linked(&event.path);
        if matches!(event.kind, Kind::Directory | Kind::Membership) {
            self.named.push(event.path.clone());
        }
    }

    /// A hidden or a linked move during a rebuild replaced the folder at `path`.
    pub(super) fn replace(&mut self, observer: &dyn Observer, path: &Path) {
        self.replaced.extend(observer.left_behind(path));
    }

    /// Update `recovered` and scan for new folders. `during` tells whether the events came while a
    /// rebuild ran.
    pub(super) fn apply(
        self,
        recovered: &mut Recovered,
        observer: &dyn Observer,
        plan: &Plan,
        during: bool,
    ) -> mokly_watch::error::Result<()> {
        recovered.replaced.extend(self.replaced);
        let replaced = &mut recovered.replaced;
        replaced.retain(|folder| !self.named.iter().any(|top| folder.starts_with(top)));
        if self.ordinary {
            recovered.early.clear();
        }
        let known = (during && !self.ordinary).then(|| observer.watched());
        observer.rescan(plan)?;
        if let Some(known) = known {
            recovered.early.extend(&observer.watched() - &known);
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/serve_watch_recovered_tests.rs"]
mod serve_watch_recovered_tests;

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_native_tests.rs"]
mod serve_watch_native_tests;
