//! Give the watcher the directories of a plan. Those that only template imports need come last.

use std::collections::BTreeSet;
use std::path::PathBuf;

use mokly_source_interface::tree::SourceTree;

use crate::error::Result;
use crate::native_attachment::{self, Batch};
use crate::observer::Inbox;
use crate::plan::Plan;

use super::State;
use super::moves::Scan;

impl State {
    /// Attach the plan while `last` still holds its watches. The platform can limit the number
    /// for all watchers together, so the optional watches of `last` make room.
    pub(super) fn attach_beside(
        &mut self,
        last: &mut Self,
        tree: &dyn SourceTree,
        plan: &Plan,
        inbox: &Inbox,
    ) -> Result<()> {
        let attached = self.attach(tree, plan, Scan::Named, inbox);
        if attached.is_ok() || last.optional.is_disjoint(&last.directories) {
            return attached;
        }
        native_attachment::release(last.watcher.as_mut(), &last.optional, &mut last.directories);
        self.attach(tree, plan, Scan::Named, inbox)
    }

    /// Update the watcher one time. Return the additions, without the directories in `tried`.
    pub(super) fn register(
        &mut self,
        plan: &Plan,
        tried: &BTreeSet<PathBuf>,
        inbox: &Inbox,
    ) -> Result<BTreeSet<PathBuf>> {
        let mut needed = self.root_directories.clone();
        let mut directories = needed.clone();
        for (target, (_, registered)) in &self.registrations {
            directories.extend(registered.iter().cloned());
            let spares = |path: &&PathBuf| plan.spares(target, path);
            needed.extend(registered.iter().filter(|path| !spares(path)).cloned());
        }
        let left = self.optional.difference(&directories).cloned();
        self.optional = directories
            .difference(&needed)
            .cloned()
            .chain(left)
            .collect();
        let advisory = self
            .directories
            .union(&directories)
            .filter(|path| !self.root_directories.contains(*path))
            .filter(|path| !path.starts_with(&plan.repository))
            .filter(|path| !self.optional.contains(*path))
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
        let batch = Batch {
            add: &add,
            remove: &remove,
            advisory: &advisory,
            optional: &self.optional,
        };
        let watcher = self.watcher.as_mut();
        let (held, refused) = (&mut self.directories, &mut self.refused);
        let attached = native_attachment::update(watcher, &batch, held, refused, inbox)?;
        directories.retain(|path| self.directories.contains(path) && !add.contains(path));
        directories.extend(attached);
        self.optional.retain(|path| directories.contains(path));
        self.directories = directories;
        self.replaced.clear();
        self.named.clear();
        Ok(add)
    }
}
