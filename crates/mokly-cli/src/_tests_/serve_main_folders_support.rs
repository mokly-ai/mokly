//! A Serve whose `main.*` makes one folder of a source root again in each load.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use mokly_sidecar::storybook::{FoundPath, MainLoad, WrittenFile};
use mokly_source_interface::read_states::FileState;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::plan::{Entry, Plan};
use unimock::{MockFn, Unimock, matching};

use super::{MainLoads, Origin};
use crate::serve_watch::serve_watch_tests::config;
use crate::serve_watch_files::ObserversMock;

pub(super) const GEN: &str = "specs/gen";

/// The files of the repository, each with its text and its time. A name with a slash at the end is
/// a folder that can be empty.
pub(super) type Disk = Arc<Mutex<BTreeMap<String, (String, u64)>>>;

/// A Serve with one `main.*`, which makes the folder `specs/gen` again.
pub(super) struct Lab {
    pub(super) root: PathBuf,
    pub(super) loads: Arc<MainLoads>,
    pub(super) plan: Plan,
    pub(super) disk: Disk,
    clock: u64,
    /// Another program than Mokly made the folder, so the load cannot tell what it found.
    pub(super) helped: bool,
    /// The new folder has no watch yet, so only its own event comes.
    pub(super) unwatched: bool,
    /// The files that are links.
    pub(super) links: Arc<Mutex<BTreeSet<String>>>,
}

fn state((text, time): &(String, u64)) -> String {
    format!("1:1:{}:{time}", text.len())
}

/// What is directly in `folder`.
fn names(disk: &BTreeMap<String, (String, u64)>, folder: &str) -> BTreeSet<String> {
    let below = disk.keys().filter_map(|file| file.strip_prefix(folder));
    let below = below.filter_map(|file| file.strip_prefix('/'));
    let below = below.filter(|file| !file.is_empty());
    below
        .map(|file| file.split('/').next().unwrap().to_owned())
        .collect()
}

fn is_folder(disk: &BTreeMap<String, (String, u64)>, path: &str) -> bool {
    disk.contains_key(&format!("{path}/")) || !names(disk, path).is_empty()
}

/// Each path below `specs/gen`, with the folders.
fn paths(disk: &BTreeMap<String, (String, u64)>) -> BTreeSet<String> {
    let above = disk.keys().flat_map(|file| Path::new(file).ancestors());
    let below = above.filter(|path| path.starts_with(GEN) && *path != Path::new(GEN));
    below.map(|path| path.to_str().unwrap().into()).collect()
}

impl Lab {
    pub(super) fn new() -> Self {
        let root = dunce::canonicalize(env!("CARGO_MANIFEST_DIR")).unwrap();
        let mut config = config("specs");
        config.repo_root = root.clone();
        config.file = root.join("mokly.config.json");
        config.roots[0].directory = root.join("specs");
        config.roots[0].identity = root.join("specs");
        Self {
            loads: Arc::default(),
            plan: Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap(),
            disk: Arc::default(),
            clock: 0,
            helped: false,
            unwatched: false,
            links: Arc::default(),
            root,
        }
    }

    pub(super) fn save(&mut self, path: &str, text: &str) {
        self.clock += 1;
        let mut disk = self.disk.lock().unwrap();
        disk.insert(path.into(), (text.into(), self.clock));
    }

    pub(super) fn remove(&self, path: &str) {
        let mut disk = self.disk.lock().unwrap();
        disk.retain(|file, _| !Path::new(file).starts_with(path));
    }

    /// A load that makes the folder again with `files`.
    pub(super) fn load(&mut self, files: &[(&str, &str)]) {
        let mut found = BTreeMap::new();
        let before = paths(&self.disk.lock().unwrap());
        {
            let disk = self.disk.lock().unwrap();
            let content = is_folder(&disk, GEN).then(|| FoundPath::Folder(names(&disk, GEN)));
            found.insert(GEN.into(), content);
            for path in &before {
                let content = disk.get(path).map_or_else(
                    || FoundPath::Folder(names(&disk, path)),
                    |file| FoundPath::File(state(file)),
                );
                found.insert(path.clone(), Some(content));
            }
            for (name, _) in files {
                let path = format!("{GEN}/{name}");
                let before = disk.get(&path).map(|file| FoundPath::File(state(file)));
                found.insert(path, before);
            }
        }
        if self.helped {
            found.clear();
        }
        self.remove(GEN);
        self.save(&format!("{GEN}/"), "");
        for (name, text) in files {
            self.save(&format!("{GEN}/{name}"), text);
        }
        let disk = self.disk.lock().unwrap();
        let mut folders = BTreeMap::from([(GEN.to_owned(), names(&disk, GEN))]);
        for (name, _) in files {
            let path = format!("{GEN}/{name}");
            for folder in Path::new(&path).ancestors().skip(1) {
                let folder = folder.to_str().unwrap();
                if folder.starts_with(GEN) {
                    folders.insert(folder.to_owned(), names(&disk, folder));
                }
            }
        }
        let written = disk.iter().filter(|(path, _)| path.starts_with(GEN));
        let written = written.filter(|(path, _)| !path.ends_with('/'));
        let written = written.map(|(path, file)| WrittenFile {
            path: path.clone(),
            digest: Some(file.0.clone()),
            state: Some(state(file)),
        });
        let now = paths(&disk);
        let gone = before.difference(&now).filter(|path| {
            let folder = Path::new(path).parent().unwrap().to_str().unwrap();
            !self.helped && is_folder(&disk, folder)
        });
        let gone = gone.map(|path| WrittenFile {
            path: path.clone(),
            ..WrittenFile::default()
        });
        self.loads.record(&MainLoad {
            source_root: self.root.to_str().unwrap().into(),
            written: written.chain(gone).collect(),
            folders,
            found,
            ..MainLoad::default()
        });
    }

    pub(super) fn observers(&self) -> Unimock {
        let root = self.root.clone();
        let name = move |path: &Path| {
            let path = path.strip_prefix(&root).unwrap();
            path.to_str().unwrap().replace('\\', "/")
        };
        let links = (self.links.clone(), name.clone());
        let [held, listed, entry] = [(); 3].map(|()| (self.disk.clone(), name.clone()));
        Unimock::new((
            ObserversMock::holds
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, path, left, digest| {
                    let disk = held.0.lock().unwrap();
                    let path = (held.1)(path);
                    let file = disk.get(&path);
                    file.map(|file| FileState::from(state(file))).as_ref() == left
                        && file.map(|file| file.0.as_str()) == digest
                        && (file.is_some() || !is_folder(&disk, &path))
                })),
            ObserversMock::touched
                .each_call(matching!(_))
                .returns(None::<SystemTime>),
            ObserversMock::renamed
                .each_call(matching!(_))
                .returns(None::<SystemTime>),
            ObserversMock::now
                .each_call(matching!())
                .returns(SystemTime::UNIX_EPOCH),
            ObserversMock::link
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    let link = links.0.lock().unwrap().contains(&(links.1)(path));
                    link.then(PathBuf::new)
                })),
            ObserversMock::entries
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    Ok(names(&listed.0.lock().unwrap(), &(listed.1)(path)))
                })),
            ObserversMock::entry
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    let disk = entry.0.lock().unwrap();
                    let path = (entry.1)(path);
                    Entry {
                        file: disk.contains_key(&path),
                        folder: is_folder(&disk, &path),
                    }
                })),
        ))
        .no_verify_in_drop()
    }

    pub(super) fn begin(&self) {
        self.loads.begin(true, &self.observers());
    }

    pub(super) fn origin(&self, path: &str, kind: Kind) -> Option<Origin> {
        let event = Event::new(self.root.join(path), kind);
        self.loads.origin(&event, &self.plan, &self.observers())
    }

    /// Take the events of `paths`, and say whether one starts a rebuild.
    pub(super) fn takes(&self, paths: &[(&str, Kind)]) -> bool {
        let mut starts = false;
        for (path, kind) in paths {
            if let Some(origin) = self.origin(path, *kind) {
                let path = self.root.join(path);
                self.loads.starts(&path, Action::Rebuild, origin);
                starts = true;
            }
        }
        starts
    }

    /// Rebuild until no event of the folder starts the next rebuild. The load of each rebuild
    /// makes the files of `next`. Give the number of rebuilds.
    pub(super) fn rebuilds(&mut self, next: impl Fn(u32) -> Vec<(String, String)>) -> u32 {
        for count in 1..100 {
            self.begin();
            let before = paths(&self.disk.lock().unwrap());
            let files = next(count);
            let files: Vec<_> = files
                .iter()
                .map(|(name, text)| (&**name, &**text))
                .collect();
            self.load(&files);
            let after = paths(&self.disk.lock().unwrap());
            let files = before.union(&after);
            let files = files.filter(|_| !self.unwatched);
            let mut events: Vec<_> = files.map(|file| (&**file, Kind::Membership)).collect();
            events.push((GEN, Kind::Directory));
            if !self.takes(&events) {
                return count;
            }
        }
        panic!("the rebuilds never end")
    }
}
