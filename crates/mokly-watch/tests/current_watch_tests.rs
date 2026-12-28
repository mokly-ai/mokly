//! Which watch still tells of the directory at its path, on a real disk.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::backend::{NativeEvents, WatchFactory};
use mokly_watch::event::Source;
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;

use paused::{paused, plan};

#[path = "support/paused.rs"]
mod paused;

struct Ignored;

impl NativeEvents for Ignored {
    fn send(&self, _: notify::Result<notify::Event>) {}
}

/// Make the directory link `link`, in the place of an earlier one.
fn link(target: &Path, link: &Path) {
    #[cfg(unix)]
    {
        let _ = fs::remove_file(link);
        std::os::unix::fs::symlink(target, link).unwrap();
    }
    #[cfg(windows)]
    {
        let _ = fs::remove_dir(link);
        std::os::windows::fs::symlink_dir(target, link).unwrap();
    }
}

#[test]
fn a_watch_is_current_until_a_link_at_its_path_gets_another_target() {
    let root = tempfile::tempdir().unwrap();
    let [folder, real, next, linked] =
        ["folder", "real", "next", "linked"].map(|name| root.path().join(name));
    for directory in [&folder, &real, &next] {
        fs::create_dir(directory).unwrap();
    }
    link(&real, &linked);
    let mut watch = paused([]).create(Arc::new(Ignored)).unwrap();
    let add = BTreeSet::from([folder.clone(), linked.clone()]);
    assert_eq!(watch.update(&add, &BTreeSet::new()).unwrap(), add);
    assert!(watch.current(&folder) && watch.current(&linked));
    fs::write(folder.join("file.txt"), "a new entry").unwrap();
    link(&real, &linked);
    assert!(watch.current(&folder) && watch.current(&linked));
    link(&next, &linked);
    assert!(watch.current(&folder) && !watch.current(&linked));
}

/// The new target of a rule link needs a new handle, which watches the other folders again.
#[tokio::test]
async fn a_new_target_of_a_rule_link_leaves_the_watches_of_other_folders_named() {
    let root = tempfile::tempdir().unwrap();
    let written = plan(root.path(), &["linked"]);
    let [real, next, linked] = ["real", "next", "linked"].map(|name| written.repository.join(name));
    let linked_to = |target: &Path| {
        let mut plan = written.clone();
        plan.link_rules(&BTreeMap::from([(linked.clone(), target.to_owned())]));
        assert!(plan.roots.contains(target));
        plan
    };
    for directory in [&real, &next] {
        fs::create_dir(directory).unwrap();
    }
    link(&real, &linked);
    let observer =
        NativeObserver::with_factory(Arc::new(WorkingTree), &linked_to(&real), paused([])).unwrap();
    link(&next, &linked);
    observer.replace(&linked_to(&next)).unwrap();
    let saved = written.repository.join("specs/saved.txt");
    fs::write(&saved, "saved").unwrap();
    let event = async {
        loop {
            observer.changed().await;
            let mut events = observer.take().into_iter().map(Result::unwrap);
            if let Some(event) = events.find(|event| event.path == saved) {
                return event;
            }
        }
    };
    let event = tokio::time::timeout(Duration::from_secs(15), event).await;
    assert_eq!(event.unwrap().source, Source::Named);
    observer.close();
}
