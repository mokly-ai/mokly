//! Directories that share one platform watch report the same events as separate watches.

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;

use paused::{paused, plan};

#[path = "support/paused.rs"]
mod paused;

/// Writes `marker` last, and returns the repository path of each event until it arrives.
async fn seen(observer: &NativeObserver, repository: &Path, marker: &str) -> BTreeSet<String> {
    fs::write(repository.join(marker), "last").unwrap();
    let mut seen = BTreeSet::new();
    while !seen.contains(marker) {
        tokio::time::timeout(Duration::from_secs(15), observer.changed())
            .await
            .unwrap();
        for event in observer.take() {
            let path = event.unwrap().path;
            let path = path.strip_prefix(repository).unwrap();
            seen.insert(path.to_str().unwrap().replace('\\', "/"));
        }
    }
    seen
}

/// More directories than one platform stream can always hold.
#[tokio::test]
async fn many_directories_are_observed_without_the_pruned_ones_between_them() {
    let root = tempfile::tempdir().unwrap();
    let repository = root.path().canonicalize().unwrap();
    for index in 0..600 {
        fs::create_dir_all(repository.join(format!("specs/{}/{index}", index % 20))).unwrap();
    }
    let pruned = "specs/7/node_modules/package";
    fs::create_dir_all(repository.join(pruned)).unwrap();
    let plan = plan(&repository, &[]);
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, paused([])).unwrap();
    fs::create_dir(repository.join("specs/7/added")).unwrap();
    observer.rescan(&plan).unwrap();
    for directory in ["specs/7/587", "specs/7/added", "specs/19/599", pruned] {
        fs::write(repository.join(directory).join("late.txt"), "late").unwrap();
    }
    let seen = seen(&observer, &repository, "specs/marker").await;
    for directory in ["specs/7/587", "specs/7/added", "specs/19/599"] {
        assert!(seen.contains(&format!("{directory}/late.txt")), "{seen:?}");
    }
    assert!(
        !seen.iter().any(|path| path.starts_with(pruned)),
        "{seen:?}"
    );
    observer.close();
}

#[cfg(unix)]
#[tokio::test]
async fn a_change_is_reported_under_each_path_that_leads_to_its_directory() {
    let root = tempfile::tempdir().unwrap();
    let repository = root.path().canonicalize().unwrap();
    fs::create_dir_all(repository.join("content/inner")).unwrap();
    std::os::unix::fs::symlink(repository.join("content"), repository.join("linked")).unwrap();
    let plan = plan(&repository, &["content", "linked/inner"]);
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, paused([])).unwrap();
    fs::write(repository.join("content/inner/late.txt"), "late").unwrap();
    let seen = seen(&observer, &repository, "specs/marker").await;
    assert!(seen.contains("content/inner/late.txt"), "{seen:?}");
    assert!(seen.contains("linked/inner/late.txt"), "{seen:?}");
    observer.close();
}
