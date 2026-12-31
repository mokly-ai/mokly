//! The changed paths that no load of a Storybook `main.*` named. A process of a load can write into
//! a file in its place, or change a path outside the source roots, and the load sees that only at a
//! path that Serve names. So the next loads look at each of these paths.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_sidecar::storybook::MainLoad;

use crate::serve_main_limits::REBUILD_LIMIT;

/// The paths of the last changes, each with the rebuilds that began since.
#[derive(Default)]
pub(super) struct Unnamed {
    /// A load of `main.*` started a process or a thread.
    helped: bool,
    paths: BTreeMap<PathBuf, u32>,
}

impl Unnamed {
    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&mut self, first: bool) {
        if first {
            self.paths.retain(|_, rebuilds| {
                *rebuilds += 1;
                *rebuilds <= REBUILD_LIMIT
            });
        }
    }

    /// Keep looking at each path below `root` that `load` changed.
    pub(super) fn left(&mut self, root: &Path, load: &MainLoad) {
        self.helped |= load.helped;
        let written = load.written.iter().map(|file| &file.path);
        let changed = written
            .chain(load.folders.keys())
            .chain(load.entries.keys())
            .chain(load.folder_links.keys());
        for path in changed {
            if let Some(rebuilds) = self.paths.get_mut(&root.join(path)) {
                *rebuilds = 0;
            }
        }
    }

    /// `path` changed, and no load named the change.
    pub(super) fn changed(&mut self, path: &Path) {
        if self.helped {
            self.paths.insert(path.to_owned(), 0);
        }
    }

    pub(super) fn paths(&self) -> impl Iterator<Item = &Path> {
        self.paths.keys().map(PathBuf::as_path)
    }
}
