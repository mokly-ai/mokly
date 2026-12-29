//! What each load of a Storybook `main.*` left at the paths that it changed, and how many rebuilds
//! in a row changed them.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_sidecar::storybook::{FoundPath, MainLoad, WrittenFile};
use mokly_source_interface::read_states::FileState;
use mokly_watch::plan::Plan;

use crate::serve_watch_files::Observers;

/// The rebuilds in a row, each started only by the writes of the one before it, after which the
/// writes to a path that changed in each one start no rebuild.
pub(super) const REBUILD_LIMIT: u32 = 10;

/// The paths that the loads changed, as the last load left them.
#[derive(Default)]
pub(super) struct Records {
    paths: BTreeMap<PathBuf, Record>,
    /// The folders in which a load made or removed a name.
    names: BTreeMap<PathBuf, Count>,
}

/// One path as the last load left it.
pub(super) struct Record {
    content: Content,
    /// A load of the last preparation read or found another content than it left.
    changed: bool,
    /// The last load told what it found here, or an edit before its change would show.
    traced: bool,
    count: Count,
}

/// What a load left at a path.
enum Content {
    /// A file, or nothing when the state is none.
    File {
        digest: Option<String>,
        state: Option<FileState>,
    },
    /// The names in a folder.
    Folder(BTreeSet<String>),
}

/// The rebuilds in a row that changed something.
#[derive(Clone, Copy, Default)]
struct Count {
    /// `rebuilds` counts the present rebuild, which can prepare twice.
    counted: bool,
    rebuilds: u32,
}

impl Records {
    /// A preparation begins, which is the first one of its rebuild when `first` is true. An edit
    /// that no watch reported ends the record of its path too.
    pub(super) fn begin(&mut self, first: bool, files: &dyn Observers) {
        self.paths.retain(|path, record| record.holds(path, files));
        for record in self.paths.values_mut() {
            record.changed = false;
            record.count.counted &= !first;
        }
        for count in self.names.values_mut() {
            count.counted &= !first;
        }
    }

    /// A load of `root` found `read` at `path`. Another content than the last load left is an edit
    /// that Serve did not take yet, and a load can write over it before Serve does.
    pub(super) fn found(&mut self, root: &Path, path: &Path, read: &[Option<String>]) {
        let edited = |record: &Record| read.iter().any(|digest| record.digest() != digest.as_ref());
        if self.paths.get(path).is_some_and(edited) {
            self.paths.remove(path);
            self.restart_below(root);
        }
    }

    /// Keep what `load` left below `root`.
    pub(super) fn left(&mut self, root: &Path, load: &MainLoad) {
        for (folder, names) in &load.folders {
            let content = Content::Folder(names.clone());
            self.keep(root, folder, content, load);
        }
        for WrittenFile {
            path,
            digest,
            state,
        } in &load.written
        {
            let content = Content::File {
                digest: digest.clone(),
                state: state.clone().map(FileState::from),
            };
            self.keep(root, path, content, load);
        }
    }

    fn keep(&mut self, root: &Path, name: &str, content: Content, load: &MainLoad) {
        let path = root.join(name);
        let last = self.paths.remove(&path);
        let found = load.found.get(name);
        let was = |content: &Content| last.as_ref().is_some_and(|last| last.content.same(content));
        let edited = found.is_some_and(|found| {
            let last = last.as_ref().map(|last| &last.content);
            !last.is_some_and(|last| last.is(found.as_ref()))
        });
        let present = content.present();
        let existed = last.as_ref().map(|last| last.content.present());
        let existed = existed.or(found.map(Option::is_some));
        // A path that the load made and removed again changed nothing.
        let temporary = last.is_none() && !present && existed == Some(false);
        let mut record = Record {
            changed: false,
            traced: found.is_some(),
            count: last.as_ref().map(|last| last.count).unwrap_or_default(),
            content,
        };
        let mut read = load.inputs.get(name).into_iter().flatten();
        let changed = !was(&record.content)
            || edited
            || read.any(|digest| record.digest() != digest.as_ref());
        record.changed = last.is_some_and(|last| last.changed) || changed && !temporary;
        if changed && !temporary {
            record.count.add();
        }
        if existed != Some(present)
            && let Some(folder) = path.parent()
        {
            self.names.entry(folder.to_owned()).or_default().add();
        }
        self.paths.insert(path, record);
    }

    /// The records that tell that `path` and each path below it is still as a load left it, or
    /// none when one of them is not.
    pub(super) fn written<'r>(
        &'r self,
        path: &'r Path,
        plan: &Plan,
        files: &dyn Observers,
    ) -> Option<Vec<(&'r Path, &'r Record)>> {
        if self.whole(path, plan, files) {
            return Some(self.below(path).collect());
        }
        // The load removed `path` together with the folder that held it.
        let mut above = path.ancestors().skip(1);
        let (folder, record) = above.find_map(|folder| {
            let (folder, record) = self.paths.get_key_value(folder)?;
            let holds = record.holds(folder, files);
            holds.then_some((folder.as_path(), record))
        })?;
        let gone = match &record.content {
            Content::File { state, .. } => state.is_none(),
            Content::Folder(names) => {
                let name = path.strip_prefix(folder).ok()?.iter().next()?;
                // An edit can have made the path before a load that cannot tell what it found.
                (record.traced || record.changed) && !names.contains(&*name.to_string_lossy())
            }
        };
        (gone && files.holds(path, None, None)).then(|| vec![(folder, record)])
    }

    /// The records at `path` and below it.
    pub(super) fn below<'r>(
        &'r self,
        path: &'r Path,
    ) -> impl Iterator<Item = (&'r Path, &'r Record)> {
        let records = self.paths.iter();
        let records = records.filter(move |(name, _)| name.starts_with(path));
        records.map(|(name, record)| (name.as_path(), record))
    }

    /// Whether `path` is still as a load left it, without the paths below a folder.
    pub(super) fn holds(&self, path: &Path, files: &dyn Observers) -> bool {
        self.paths
            .get(path)
            .is_some_and(|record| record.holds(path, files))
    }

    /// Whether `path` and each path below it that Serve can watch is still as a load left it.
    fn whole(&self, path: &Path, plan: &Plan, files: &dyn Observers) -> bool {
        let Some(record) = self.paths.get(path) else {
            return false;
        };
        let below = |name: &String| {
            let path = path.join(name);
            self.whole(&path, plan, files) || plan.denied(&path, files.entry(&path).folder)
        };
        record.holds(path, files)
            && match &record.content {
                Content::File { .. } => true,
                Content::Folder(names) => names.iter().all(below),
            }
    }

    /// Whether the change that `record` holds at `path` can still settle.
    pub(super) fn follows(&self, path: &Path, record: &Record) -> bool {
        let limited = |count: &Count| count.rebuilds >= REBUILD_LIMIT;
        let mut folders = path.ancestors().skip(1);
        record.changed
            && !limited(&record.count)
            && !folders.any(|folder| self.names.get(folder).is_some_and(limited))
    }

    /// An edit at `path` ends the record of each path there and below, and the count of each made
    /// folder that holds it.
    pub(super) fn edited(&mut self, path: &Path) {
        let paths = &self.paths;
        let made = |folder: &Path| {
            let record = paths.get(folder);
            record.is_some_and(|record| matches!(record.content, Content::Folder(_)))
        };
        self.names
            .retain(|folder, _| !(path.starts_with(folder) && made(folder)));
        self.paths.retain(|file, _| !file.starts_with(path));
    }

    /// Start each count at or below `folder` again.
    pub(super) fn restart_below(&mut self, folder: &Path) {
        for (path, count) in self.counts() {
            if path.starts_with(folder) {
                count.rebuilds = 0;
            }
        }
    }

    /// Start each count again, apart from those that reached the limit.
    pub(super) fn restart(&mut self) {
        for (_, count) in self.counts() {
            if count.rebuilds < REBUILD_LIMIT {
                count.rebuilds = 0;
            }
        }
        self.names.retain(|_, count| count.rebuilds > 0);
    }

    fn counts(&mut self) -> impl Iterator<Item = (&PathBuf, &mut Count)> {
        let paths = self.paths.iter_mut();
        let paths = paths.map(|(path, record)| (path, &mut record.count));
        paths.chain(self.names.iter_mut())
    }
}

impl Record {
    fn digest(&self) -> Option<&String> {
        match &self.content {
            Content::File { digest, .. } => digest.as_ref(),
            Content::Folder(_) => None,
        }
    }

    fn holds(&self, path: &Path, files: &dyn Observers) -> bool {
        match &self.content {
            Content::File { digest, state } => files.holds(path, state.as_ref(), digest.as_deref()),
            Content::Folder(names) => {
                files.entry(path).folder && files.entries(path).is_ok_and(|now| now == *names)
            }
        }
    }
}

impl Content {
    fn present(&self) -> bool {
        !matches!(self, Self::File { state: None, .. })
    }

    /// Whether a load left the same content again. The state of a file does not matter.
    fn same(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::File { digest: left, .. }, Self::File { digest: right, .. }) => left == right,
            (Self::Folder(left), Self::Folder(right)) => left == right,
            _ => false,
        }
    }

    /// Whether the next load found this content untouched.
    fn is(&self, found: Option<&FoundPath>) -> bool {
        match (self, found) {
            (Self::File { state, .. }, None) => state.is_none(),
            (Self::File { state, .. }, Some(FoundPath::File(found))) => {
                *state == Some(FileState::from(found.clone()))
            }
            (Self::Folder(names), Some(FoundPath::Folder(found))) => names == found,
            _ => false,
        }
    }
}

impl Count {
    fn add(&mut self) {
        if !self.counted {
            self.counted = true;
            self.rebuilds = self.rebuilds.saturating_add(1);
        }
    }
}
