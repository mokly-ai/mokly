//! What a load of `main.*` with a process leaves on a real disk: temporary paths and links to
//! folders.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_server::changes::{ChangeCancellation, ChangeToken};
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::storybook::{FolderEntries, MainFolders, MainLoad, ReadStorybookParams};
#[cfg(unix)]
use mokly_sidecar::storybook::{FolderLink, FoundPath};
use mokly_sidecar::wire::MethodResult;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::plan::Plan;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use super::{MainLoads, Origin};
use crate::serve_main_limits::REBUILD_LIMIT;
use crate::serve_pool::serve_pool_support::capacity;
use crate::serve_pool::{PoolScheduling, ServePool};
use crate::serve_watch::serve_watch_tests::config;
use crate::serve_watch_files::{NativeObservers, Observers};

const TEMPORARY: &str = "specs/tmp.stories.tsx";

/// A repository with the source root `specs`.
struct Place {
    _folder: TempDir,
    root: PathBuf,
    plan: Plan,
    loads: Arc<MainLoads>,
    files: NativeObservers,
}

impl Place {
    fn new() -> Self {
        let folder = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(folder.path()).unwrap();
        fs::create_dir(root.join("specs")).unwrap();
        let mut config = config("specs");
        config.repo_root.clone_from(&root);
        config.file = root.join("mokly.config.json");
        config.roots[0].directory = root.join("specs");
        config.roots[0].identity = root.join("specs");
        let loads = Arc::<MainLoads>::default();
        let plan = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
        loads.watch(&plan);
        Self {
            _folder: folder,
            root,
            plan,
            loads,
            files: NativeObservers(Arc::new(WorkingTree)),
        }
    }

    /// A rebuild with one load.
    fn load(&self, load: MainLoad) {
        self.loads.begin(true, &self.files);
        self.ends(load);
    }

    /// The end of a load.
    fn ends(&self, load: MainLoad) {
        self.loads.record(&MainLoad {
            source_root: self.root.to_str().unwrap().into(),
            ..load
        });
    }

    /// When an entry of `specs` last changed.
    fn time(&self) -> String {
        let time = self.files.renamed(&self.root.join("specs/any")).unwrap();
        let time = time.duration_since(SystemTime::UNIX_EPOCH).unwrap();
        time.as_nanos().to_string()
    }

    /// Repeat `change` until the coarse clock of the kernel gives `specs` another time.
    fn changed(&self, change: impl Fn()) {
        let before = self.time();
        while self.time() == before {
            change();
        }
    }

    /// A process of the load changes an entry of `specs`, and the load found `found` before.
    fn changes(&self, found: Option<String>) {
        self.changed(|| {
            fs::write(self.root.join(TEMPORARY), "").unwrap();
            fs::remove_file(self.root.join(TEMPORARY)).unwrap();
        });
        let entries = FolderEntries {
            found,
            left: self.time(),
        };
        self.load(MainLoad {
            entries: BTreeMap::from([("specs".into(), entries)]),
            ..MainLoad::default()
        });
    }

    /// Take the event of `path`, and give its origin when it starts a rebuild.
    fn takes(&self, path: &str) -> Option<Origin> {
        let path = self.root.join(path);
        let event = Event::new(path.clone(), Kind::Membership);
        let origin = self.loads.origin(&event, &self.plan, &self.files);
        origin.inspect(|origin| self.loads.starts(&path, Action::Rebuild, *origin))
    }
}

#[test]
fn a_path_that_came_and_went_in_a_load_starts_no_rebuild() {
    let place = Place::new();
    assert_eq!(place.takes(TEMPORARY), Some(Origin::Edit), "no load yet");
    place.changes(Some("1".into()));
    assert_eq!(place.takes(TEMPORARY), Some(Origin::Load), "the first load");
    let retry = |failed| {
        let event = Event::new(place.root.join(TEMPORARY), Kind::File);
        place.loads.retry(&event, failed, &place.files)
    };
    for _ in 0..3 {
        place.changes(Some(place.time()));
        assert_eq!(place.takes(TEMPORARY), None);
        assert_eq!(place.takes("specs/tmp/deep/a.stories.tsx"), None);
    }
    assert_eq!(retry(false), None);
    assert_eq!(retry(true), Some(Origin::Load));
    // A folder that the load made held no path of a person before.
    place.changes(None);
    assert_eq!(place.takes(TEMPORARY), None);
}

#[test]
fn a_change_beside_a_temporary_path_starts_a_rebuild() {
    let place = Place::new();
    place.changes(Some("1".into()));
    place.changes(Some(place.time()));
    let save = || fs::write(place.root.join("specs/person.stories.tsx"), "").unwrap();
    let remove = || fs::remove_file(place.root.join("specs/person.stories.tsx")).unwrap();
    save();
    assert_eq!(place.takes("specs/person.stories.tsx"), Some(Origin::Edit));
    place.changes(Some(place.time()));
    place.changed(|| {
        save();
        remove();
    });
    assert_eq!(place.takes("specs/person.stories.tsx"), Some(Origin::Edit));
    // The next load begins before Serve takes the event of the removed file.
    place.changes(Some(place.time()));
    assert_eq!(place.takes("specs/person.stories.tsx"), Some(Origin::Load));
}

#[test]
fn a_folder_that_changes_between_the_loads_ends_its_rebuilds_at_the_limit() {
    let place = Place::new();
    for _ in 1..REBUILD_LIMIT {
        place.changes(Some("1".into()));
        assert_eq!(place.takes(TEMPORARY), Some(Origin::Load));
    }
    place.changes(Some("1".into()));
    assert_eq!(place.takes(TEMPORARY), None);
    fs::write(place.root.join("specs/person.stories.tsx"), "").unwrap();
    assert_eq!(place.takes("specs/person.stories.tsx"), Some(Origin::Edit));
    place.changes(Some("1".into()));
    assert_eq!(place.takes(TEMPORARY), Some(Origin::Load));
}

/// A load that makes the link `specs/lnk` to `real` again, and `real` too when `made` is true.
#[cfg(unix)]
fn links(place: &Place, made: bool) {
    let [path, real] = ["specs/lnk", "real"].map(|path| place.root.join(path));
    place.loads.begin(true, &place.files);
    let link = |target, made| FolderLink {
        target,
        folder: crate::serve_main_content::folder_identity(&path).unwrap(),
        made,
    };
    let found = place.files.link(&path);
    let found = found.map(|to| FoundPath::Link(link(to.to_str().unwrap().into(), false)));
    let _ = fs::remove_file(&path);
    std::os::unix::fs::symlink("../real", &path).unwrap();
    if made {
        fs::remove_dir(&real).unwrap();
        fs::create_dir(&real).unwrap();
    }
    place.ends(MainLoad {
        folder_links: BTreeMap::from([("specs/lnk".into(), link("../real".into(), made))]),
        found: BTreeMap::from([("specs/lnk".into(), found)]),
        ..MainLoad::default()
    });
}

#[cfg(unix)]
#[test]
fn a_link_to_a_folder_that_a_load_makes_again_settles() {
    let place = Place::new();
    let [real, other, link] = ["real", "other", "specs/lnk"].map(|path| place.root.join(path));
    let relink = |target: &str| {
        fs::remove_file(&link).unwrap();
        std::os::unix::fs::symlink(target, &link).unwrap();
    };
    links(&place, false);
    assert_eq!(place.takes("specs/lnk"), Some(Origin::Load), "it is new");
    links(&place, false);
    assert_eq!(place.takes("specs/lnk"), None, "it leads nowhere again");
    fs::create_dir(&real).unwrap();
    assert_eq!(place.takes("specs/lnk"), Some(Origin::Edit));
    let settle = |made| {
        links(&place, made);
        assert_eq!(place.takes("specs/lnk"), Some(Origin::Load));
        links(&place, made);
        assert_eq!(place.takes("specs/lnk"), None);
    };
    settle(false);
    fs::create_dir(&other).unwrap();
    relink("../other");
    assert_eq!(place.takes("specs/lnk"), Some(Origin::Edit));
    settle(false);
    // The load writes over a link of a person before Serve takes its event.
    relink("../other");
    links(&place, false);
    assert_eq!(place.takes("specs/lnk"), Some(Origin::Load));
    fs::rename(&real, place.root.join("old")).unwrap();
    fs::create_dir(&real).unwrap();
    assert_eq!(place.takes("specs/lnk"), Some(Origin::Edit));
    // A load that makes the folder behind the link too finds another one each time.
    settle(true);
    // After the load, another folder there comes from a person.
    fs::rename(&real, place.root.join("older")).unwrap();
    fs::create_dir(&real).unwrap();
    assert_eq!(place.takes("specs/lnk"), Some(Origin::Edit));
    // A link can lead back to itself, or through a file.
    fs::remove_dir(&real).unwrap();
    std::os::unix::fs::symlink("specs/lnk", &real).unwrap();
    settle(false);
    fs::write(place.root.join("file"), "").unwrap();
    relink("../file/deep");
    assert_eq!(
        crate::serve_main_content::folder_identity(&link),
        Some(String::new())
    );
}

#[test]
fn only_a_request_of_the_working_tree_names_the_folders_of_main() {
    let place = Place::new();
    place.changes(None);
    fs::create_dir_all(place.root.join("specs/gen/deep")).unwrap();
    place.load(MainLoad {
        folders: BTreeMap::from([("specs/gen".into(), BTreeSet::from(["deep".into()]))]),
        ..MainLoad::default()
    });
    let named = Arc::new(Mutex::new(None));
    let request = |loads: &Arc<MainLoads>, base: Option<Arc<dyn ChangeCancellation>>| {
        let named = named.clone();
        let inner = PoolMock::request
            .next_call(matching!(_))
            .answers_arc(Arc::new({
                let named = named.clone();
                move |_, call| {
                    let Call::ReadStorybook(params) = call else {
                        panic!("another call")
                    };
                    *named.lock().unwrap() = params.main_folders;
                    Ok(MethodResult::Empty)
                }
            }));
        let inner = Arc::new(Unimock::new(inner));
        let pool = ServePool::new(inner, capacity(1)).with_main_loads(loads.clone());
        let call = Call::ReadStorybook(ReadStorybookParams {
            source_root: place.root.to_str().unwrap().into(),
            configuration_directory: ".".into(),
            folder: ".storybook".into(),
            repository_roots: vec![],
            module_resolution: Default::default(),
            optional: false,
            main_folders: None,
        });
        pool.pool(base).request(call).unwrap();
        named.lock().unwrap().take()
    };
    let folders = MainFolders {
        roots: BTreeSet::from(["specs".into()]),
        known: BTreeSet::from(["specs".into(), "specs/gen".into()]),
    };
    assert_eq!(request(&place.loads, None), Some(folders));
    let base = Arc::new(ChangeToken::default());
    assert_eq!(request(&place.loads, Some(base)), None);
    assert_eq!(
        request(&Arc::default(), None),
        None,
        "Serve watches nothing"
    );
}
