//! How many rebuilds the writes of `main.*` can start. In a chain of rebuilds, a write of a load
//! starts each next one, and no edit comes between them.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

/// The rebuilds of one chain that changed a path, after which the writes to it start no rebuild.
pub(super) const REBUILD_LIMIT: u32 = 10;

/// The rebuilds of the chain that changed something. A rebuild that changes nothing keeps it.
#[derive(Clone, Copy, Default)]
pub(super) struct Count {
    /// `rebuilds` counts the present rebuild, which can prepare twice.
    counted: bool,
    rebuilds: u32,
}

impl Count {
    /// The present rebuild changed it.
    pub(super) fn add(&mut self) {
        if !self.counted {
            self.counted = true;
            self.rebuilds = self.rebuilds.saturating_add(1);
        }
    }

    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&mut self, first: bool) {
        self.counted &= !first;
    }

    pub(super) fn limited(self) -> bool {
        self.rebuilds >= REBUILD_LIMIT
    }

    pub(super) fn zero(self) -> bool {
        self.rebuilds == 0
    }

    pub(super) fn restart(&mut self) {
        self.rebuilds = 0;
    }
}

/// The counts of the folders in which the loads change paths under new names.
#[derive(Default)]
pub(super) struct FolderCounts {
    /// The rebuilds of the chain that changed something in a folder that a load made.
    made: BTreeMap<PathBuf, Count>,
    /// The rebuilds of the chain that began for a new or a removed name in another folder.
    names: BTreeMap<PathBuf, Count>,
    /// The folders of `names` for which the next rebuild begins.
    next: BTreeSet<PathBuf>,
}

impl FolderCounts {
    pub(super) fn begin(&mut self, first: bool) {
        for count in self.all().map(|(_, count)| count) {
            count.begin(first);
        }
        if first {
            for folder in std::mem::take(&mut self.next) {
                let count = self.names.entry(folder).or_default();
                // The rebuild that first made a name there counts too.
                count.rebuilds = count.rebuilds.max(1).saturating_add(1);
            }
        }
    }

    /// The present rebuild changed something in `folder`, which a load made.
    pub(super) fn changed(&mut self, folder: &Path) {
        self.made.entry(folder.to_owned()).or_default().add();
    }

    /// A new or a removed name in `folder`, which no load made, starts the next rebuild.
    pub(super) fn starts(&mut self, folder: PathBuf) {
        self.next.insert(folder);
    }

    pub(super) fn made_limited(&self, folder: &Path) -> bool {
        self.made.get(folder).is_some_and(|count| count.limited())
    }

    pub(super) fn names_limited(&self, folder: &Path) -> bool {
        self.names.get(folder).is_some_and(|count| count.limited())
    }

    /// An edit at `path` ends the count of each folder at or below it, and of each made folder that
    /// holds it.
    pub(super) fn edited(&mut self, path: &Path) {
        self.names.retain(|folder, _| !folder.starts_with(path));
        self.made
            .retain(|folder, _| !path.starts_with(folder) && !folder.starts_with(path));
    }

    /// Forget `folder`, which a load removed, and say whether it had no count to keep.
    pub(super) fn forget(&mut self, folder: &Path) -> bool {
        let forgets = self.made.get(folder).is_none_or(|count| count.zero());
        if forgets {
            self.made.remove(folder);
        }
        forgets
    }

    pub(super) fn all(&mut self) -> impl Iterator<Item = (&PathBuf, &mut Count)> {
        self.made.iter_mut().chain(self.names.iter_mut())
    }
}
