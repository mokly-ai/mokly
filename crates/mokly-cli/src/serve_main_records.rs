//! What each load of a Storybook `main.*` left at the paths that it changed, and how many rebuilds
//! in a row changed them.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_sidecar::storybook::{MainLoad, WrittenFile};
use mokly_source_interface::read_states::FileState;
use mokly_watch::plan::Plan;

use crate::serve_main_content::Content;
use crate::serve_main_limits::{Count, FolderCounts};
use crate::serve_watch_files::Observers;

/// The paths that the loads changed, as the last load left them.
#[derive(Default)]
pub(super) struct Records {
    paths: BTreeMap<PathBuf, Record>,
    folders: FolderCounts,
}

/// One path as the last load left it.
#[derive(Default)]
pub(super) struct Record {
    content: Content,
    /// A load of the last preparation read or found another content than it left.
    changed: bool,
    /// A load of the last preparation made the path, or removed it.
    moved: bool,
    /// A load of the present rebuild changed the path, or tried to.
    touched: bool,
    count: Count,
}

impl Record {
    /// The present rebuild removed the path. Later, a person can make and remove it again.
    fn removed(&self) -> bool {
        self.touched && !self.content.present()
    }
}

impl Records {
    /// A preparation begins, which is the first one of its rebuild when `first` is true. An edit
    /// that no watch reported ends the record of its path too.
    pub(super) fn begin(&mut self, first: bool, files: &dyn Observers) {
        let edited = |path: &&PathBuf| !self.holds(path, files);
        let edited: Vec<_> = self.paths.keys().filter(edited).cloned().collect();
        for path in edited {
            self.paths.remove(&path);
            self.folders.edited(&path);
        }
        for record in self.paths.values_mut() {
            record.changed = false;
            record.moved = false;
            record.touched &= !first;
            record.count.begin(first);
        }
        self.folders.begin(first);
    }

    /// A load of `root` found `read` at `path`. Another content than the last load left is an edit
    /// that Serve did not take yet, and a load can write over it before Serve does.
    pub(super) fn found(&mut self, root: &Path, path: &Path, read: &[Option<String>]) {
        let edited = |record: &Record| {
            read.iter()
                .any(|digest| record.content.digest() != digest.as_ref())
        };
        if self.paths.get(path).is_some_and(edited) {
            self.paths.remove(path);
            self.restart_below(root);
        }
    }

    /// Keep what `load` left below `root`.
    pub(super) fn left(&mut self, root: &Path, load: &MainLoad) {
        let mut contents = BTreeMap::new();
        for (folder, names) in &load.folders {
            // A load that ran another program cannot name each path that is gone.
            if let Some(Record {
                content: Content::Folder(last),
                ..
            }) = self.paths.get(&root.join(folder))
            {
                let gone = last.difference(names);
                contents.extend(gone.map(|name| (format!("{folder}/{name}"), Content::NOTHING)));
            }
        }
        for (folder, names) in &load.folders {
            contents.insert(folder.clone(), Content::Folder(names.clone()));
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
                link: load.links.contains(path),
            };
            contents.insert(path.clone(), content);
        }
        let (mut changed, mut kept) = (BTreeSet::new(), BTreeSet::new());
        for (name, content) in contents {
            let path = root.join(&name);
            if self.keep(&path, &name, content, load) {
                changed.extend(path.ancestors().map(Path::to_owned));
            }
            kept.insert(path);
        }
        // The records of an earlier load below a path that is gone tell nothing more.
        let absent = |path: &&PathBuf| !self.paths[*path].content.present();
        let gone: BTreeSet<_> = kept.iter().filter(absent).cloned().collect();
        self.paths.retain(|path, _| {
            let mut above = path.ancestors().skip(1);
            kept.contains(path) || !above.any(|folder| gone.contains(folder))
        });
        for folder in changed.iter().filter(|folder| made(&self.paths, folder)) {
            self.folders.changed(folder);
        }
    }

    /// Keep what `load` left at `path`, and say whether the load changed it.
    fn keep(&mut self, path: &Path, name: &str, content: Content, load: &MainLoad) -> bool {
        let last = self.paths.remove(path);
        let found = load.found.get(name);
        let same = last
            .as_ref()
            .is_some_and(|last| last.content.same(&content));
        let edited = found.is_some_and(|found| {
            let last = last.as_ref().map(|last| &last.content);
            !last.is_some_and(|last| last.is(found.as_ref()))
        });
        let present = content.present();
        let existed = last.as_ref().map(|last| last.content.present());
        let existed = existed.or(found.map(Option::is_some));
        // A path that the load made and removed again changed nothing.
        let temporary = last.is_none() && !present && existed == Some(false);
        let mut record = last.unwrap_or_default();
        record.content = content;
        record.touched = true;
        let mut read = load.inputs.get(name).into_iter().flatten();
        let read = read.any(|digest| record.content.digest() != digest.as_ref());
        let changed = !temporary && (!same || edited || read);
        if changed {
            record.changed = true;
            record.count.add();
        }
        record.moved |= changed && existed != Some(present);
        self.paths.insert(path.to_owned(), record);
        changed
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
            let record = self.paths.get(path)?;
            let own = record.content.present() || record.removed();
            return own.then(|| self.below(path).collect());
        }
        // The load removed `path` together with the folder that held it. A path that is gone from
        // another folder can be the file of a person.
        let mut above = path.ancestors().skip(1);
        let (folder, record) = above.find_map(|folder| self.paths.get_key_value(folder))?;
        let gone = record.removed() && self.holds(folder, files);
        gone.then(|| vec![(folder.as_path(), record)])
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
        let Some(record) = self.paths.get(path) else {
            return false;
        };
        match &record.content {
            Content::File {
                digest,
                state,
                link,
            } => {
                // A load can move a file into a folder that it made without a look at the file.
                let kept = || {
                    let folder = path
                        .parent()
                        .is_some_and(|folder| made(&self.paths, folder));
                    !folder || state.is_none() || files.link(path).is_some() == *link
                };
                files.holds(path, state.as_ref(), digest.as_deref()) && kept()
            }
            Content::Folder(names) => {
                files.entry(path).folder && files.entries(path).is_ok_and(|now| now == *names)
            }
        }
    }

    /// Whether a load of the present rebuild made the folder `path`.
    pub(super) fn remade(&self, path: &Path) -> bool {
        self.paths.get(path).is_some_and(|record| record.touched) && made(&self.paths, path)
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
        self.holds(path, files)
            && match &record.content {
                Content::File { .. } => true,
                Content::Folder(names) => names.iter().all(below),
            }
    }

    /// Whether one of the changes of `written` can still settle, and so starts the next rebuild.
    pub(super) fn follow(&mut self, written: &[PathBuf]) -> bool {
        let mut follows = false;
        for path in written {
            let Some(record) = self.paths.get(path).filter(|record| record.changed) else {
                continue;
            };
            let folder = path.parent().filter(|_| record.moved);
            let folder = folder.filter(|folder| !made(&self.paths, folder));
            let mut around = path.ancestors();
            if record.count.limited()
                || folder.is_some_and(|folder| self.folders.names_limited(folder))
                || around.any(|path| made(&self.paths, path) && self.folders.made_limited(path))
            {
                continue;
            }
            follows = true;
            if let Some(folder) = folder {
                self.folders.starts(folder.to_owned());
            }
        }
        follows
    }

    /// An edit at `path` ends the record of each path there and below, and the count of each made
    /// folder that holds it.
    pub(super) fn edited(&mut self, path: &Path) {
        self.folders.edited(path);
        self.paths.retain(|file, _| !file.starts_with(path));
    }

    /// Start each count at or below `folder` again.
    pub(super) fn restart_below(&mut self, folder: &Path) {
        for (path, count) in self.counts() {
            if path.starts_with(folder) {
                count.restart();
            }
        }
    }

    /// Start each count again, apart from those that reached the limit.
    pub(super) fn restart(&mut self) {
        for (_, count) in self.counts() {
            if !count.limited() {
                count.restart();
            }
        }
    }

    fn counts(&mut self) -> impl Iterator<Item = (&PathBuf, &mut Count)> {
        let paths = self.paths.iter_mut();
        let paths = paths.map(|(path, record)| (path, &mut record.count));
        paths.chain(self.folders.all())
    }
}

/// Whether the last load left a folder at `path` that it made.
fn made(paths: &BTreeMap<PathBuf, Record>, path: &Path) -> bool {
    let record = paths.get(path);
    record.is_some_and(|record| matches!(record.content, Content::Folder(_)))
}
