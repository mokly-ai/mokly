//! Directories that share one platform watch report the same events as separate watches.

use std::collections::BTreeSet;
use std::fs;
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use paused::{paused, plan};

#[path = "support/paused.rs"]
mod paused;

/// Writes `marker` last, and returns the repository path of each event until it and each
/// `expected` path arrived.
async fn seen(observer: &NativeObserver, plan: &Plan, expected: &[&str]) -> BTreeSet<String> {
    fs::write(plan.repository.join("specs/marker"), "last").unwrap();
    let mut seen = BTreeSet::new();
    while !seen.contains("specs/marker") || expected.iter().any(|path| !seen.contains(*path)) {
        let changed = tokio::time::timeout(Duration::from_secs(15), observer.changed());
        assert!(changed.await.is_ok(), "{expected:?} {seen:?}");
        for event in observer.take() {
            let path = event.unwrap().path;
            let path = path.strip_prefix(&plan.repository).unwrap();
            seen.insert(path.to_str().unwrap().replace('\\', "/"));
        }
    }
    seen
}

/// More directories than the number of paths that one platform stream can always hold.
#[tokio::test]
async fn many_directories_are_observed_without_the_pruned_ones_between_them() {
    let root = tempfile::tempdir().unwrap();
    let plan = plan(root.path(), &[]);
    let specs = plan.repository.join("specs");
    for index in 0..1200 {
        fs::create_dir_all(specs.join(format!("{}/{index}", index % 20))).unwrap();
    }
    let pruned = "7/node_modules/package";
    fs::create_dir_all(specs.join(pruned)).unwrap();
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, paused([])).unwrap();
    fs::create_dir(specs.join("7/added")).unwrap();
    observer.rescan(&plan).unwrap();
    for directory in [pruned, "7/587", "7/added", "19/1199"] {
        fs::write(specs.join(directory).join("late.txt"), "late").unwrap();
    }
    let expected = ["7/587", "7/added", "19/1199"].map(|path| format!("specs/{path}/late.txt"));
    let seen = seen(&observer, &plan, &expected.each_ref().map(String::as_str)).await;
    assert!(!seen.iter().any(|path| path.contains(pruned)), "{seen:?}");
    observer.close();
}

#[cfg(unix)]
#[tokio::test]
async fn a_change_is_reported_under_each_path_that_leads_to_its_directory() {
    let root = tempfile::tempdir().unwrap();
    let plan = plan(root.path(), &["content", "linked/inner"]);
    let content = plan.repository.join("content");
    fs::create_dir_all(content.join("inner")).unwrap();
    std::os::unix::fs::symlink(&content, plan.repository.join("linked")).unwrap();
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, paused([])).unwrap();
    fs::write(content.join("inner/late.txt"), "late").unwrap();
    let expected = ["content/inner/late.txt", "linked/inner/late.txt"];
    seen(&observer, &plan, &expected).await;
    observer.close();
}

/// Linux and Windows name only the moved parent, so they start no rebuild for the root below it.
#[cfg(target_os = "macos")]
#[tokio::test]
async fn a_root_below_a_moved_directory_is_reported() {
    let root = tempfile::tempdir().unwrap();
    let plan = plan(root.path(), &["group/content"]);
    let group = plan.repository.join("group");
    let next = plan.repository.join("next");
    fs::create_dir_all(group.join("content")).unwrap();
    fs::create_dir_all(next.join("content")).unwrap();
    fs::write(next.join("content/new.txt"), "new").unwrap();
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, paused([])).unwrap();
    fs::rename(&group, plan.repository.join("old")).unwrap();
    fs::rename(&next, &group).unwrap();
    seen(&observer, &plan, &["group/content"]).await;
    observer.close();
}
