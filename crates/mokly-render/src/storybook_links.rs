//! The links that a candidate Storybook folder passes before it reaches the folder that it selects.
//!
//! Serve watches exactly the links that the sidecar followed. A new target of one of them can
//! keep the selected folder and still lead through other links, so a record needs a new list
//! before Serve can use it again. The list belongs to the folder and not to one record: a plugin
//! can write a link in each compile, and then the lists of two compiles never agree with the disk
//! together.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_sidecar::compiled::{PhysicalInput, StorybookLinks};
use mokly_source_interface::read_states::FollowedLinks;

use crate::input_stamp::InputStamp;
use crate::physical_inputs::PhysicalInputs;
use crate::runtime::Runtime;

type Links = BTreeMap<PathBuf, Option<PathBuf>>;

/// The last list of each candidate folder. Only the watched side of Serve keeps one, because the
/// files of another side do not change.
pub(crate) struct FolderLinks {
    reader: Arc<dyn PhysicalInputs>,
    folders: Mutex<BTreeMap<PathBuf, Links>>,
    /// The files that `paths` left out.
    blocking: Mutex<BTreeSet<PathBuf>>,
}

impl FolderLinks {
    pub(crate) fn new(reader: Arc<dyn PhysicalInputs>) -> Self {
        Self {
            reader,
            folders: Mutex::default(),
            blocking: Mutex::default(),
        }
    }

    /// Replace the lists of the folders that one sidecar request probed.
    pub(crate) fn record<'p>(
        &self,
        root: &Path,
        folders: impl IntoIterator<Item = &'p String>,
        links: &BTreeMap<String, StorybookLinks>,
    ) {
        let mut held = self.lock();
        for folder in folders {
            let passed = links.get(folder).into_iter().flatten();
            let passed = passed
                .map(|(link, target)| (root.join(link), target.as_ref().map(PathBuf::from)))
                .collect();
            held.insert(root.join(folder), passed);
        }
    }

    /// The links of the candidate folders, and the missing paths on the way. A file on the way is
    /// left out, because a write of it changes nothing. `blocked` then names it, also when the
    /// file is gone by that time.
    pub(crate) fn paths<'p>(
        &self,
        folders: impl IntoIterator<Item = &'p PathBuf>,
    ) -> BTreeSet<PathBuf> {
        self.select(folders, |link, target| !self.blocks(link, target))
    }

    /// Whether each link of the candidate folders still has its written target.
    pub(crate) fn current<'p>(&self, folders: impl IntoIterator<Item = &'p PathBuf>) -> bool {
        self.select(folders, |link, target| {
            !self.reader.matches_link(link, target).unwrap_or(false)
        })
        .is_empty()
    }

    fn blocks(&self, link: &Path, target: Option<&Path>) -> bool {
        let blocks = target.is_none()
            && !matches!(self.reader.matches(link, &PhysicalInput::Absent), Ok(true));
        if blocks {
            self.blocking().insert(link.into());
        }
        blocks
    }

    fn blocking(&self) -> MutexGuard<'_, BTreeSet<PathBuf>> {
        self.blocking
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    fn select<'p>(
        &self,
        folders: impl IntoIterator<Item = &'p PathBuf>,
        admits: impl Fn(&Path, Option<&Path>) -> bool,
    ) -> BTreeSet<PathBuf> {
        let held = self.lock();
        folders
            .into_iter()
            .filter_map(|folder| held.get(folder))
            .flatten()
            .filter(|(link, target)| admits(link, target.as_deref()))
            .map(|(link, _)| link.clone())
            .collect()
    }

    fn lock(&self) -> MutexGuard<'_, BTreeMap<PathBuf, Links>> {
        self.folders
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

impl FollowedLinks for FolderLinks {
    fn moved(&self, path: &Path) -> bool {
        self.lock().values().any(|links| {
            links.get(path).is_some_and(|target| {
                matches!(self.reader.matches_link(path, target.as_deref()), Ok(false))
            })
        })
    }

    fn blocked(&self) -> BTreeSet<PathBuf> {
        let (held, blocking) = (self.lock(), self.blocking());
        let ends = held
            .values()
            .flatten()
            .filter(|(_, target)| target.is_none());
        ends.map(|(link, _)| link)
            .filter(|link| blocking.contains(*link))
            .cloned()
            .collect()
    }
}

impl Runtime {
    /// Whether the links of the Storybook folders of a stamp still have their written targets.
    pub(crate) fn folder_links_current(&self, stamp: &InputStamp) -> bool {
        self.folder_links
            .as_ref()
            .is_none_or(|links| links.current(stamp.storybook_setups.keys()))
    }
}

#[cfg(test)]
#[path = "_tests_/storybook_links_tests.rs"]
mod storybook_links_tests;
