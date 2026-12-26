//! Links that replace a directory between its check and its registration.
#![cfg(unix)]

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{SourceTree, SourceTreeMock};
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use unimock::{MockFn, Unimock, matching};

use paused::{Step, paused, plan};
use support::wait;

#[path = "support/paused.rs"]
mod paused;
mod support;

/// The repository `repo`, the unrelated folder `outside`, and the canonical path of both.
fn repository_beside_a_folder() -> (tempfile::TempDir, PathBuf, PathBuf) {
    let root = tempfile::tempdir().unwrap();
    let parent = root.path().canonicalize().unwrap();
    let outside = parent.join("outside");
    fs::create_dir_all(outside.join("inner/deeper")).unwrap();
    (root, parent.join("repo"), outside)
}

fn replace_with_link(directory: PathBuf, target: PathBuf) -> Step {
    Box::new(|| {
        fs::remove_dir_all(&directory).unwrap();
        symlink(target, directory).unwrap();
    })
}

/// Writes `marker`, and checks the events until it arrives.
async fn assert_no_event_before(observer: &NativeObserver, marker: &Path, unwanted: &str) {
    fs::write(marker, "last").unwrap();
    let mut seen = Vec::new();
    while !seen.iter().any(|path| path == marker) {
        tokio::time::timeout(Duration::from_secs(15), observer.changed())
            .await
            .unwrap();
        seen.extend(observer.take().into_iter().map(|event| event.unwrap().path));
    }
    assert!(
        !seen.iter().any(|path| path.ends_with(unwanted)),
        "{seen:?}"
    );
}

#[tokio::test]
async fn a_link_that_replaces_a_directory_during_the_attachment_gets_no_watch() {
    for replaced in ["specs/cards", "assets/icons", "content"] {
        let (_root, repository, outside) = repository_beside_a_folder();
        let directory = repository.join(replaced);
        fs::create_dir_all(directory.join("inner")).unwrap();
        let mut plan = plan(&repository, &["content"]);
        plan.resources(&BTreeSet::from(["assets/icons/inner/logo.svg".into()]));
        let factory = paused([replace_with_link(directory.clone(), outside.clone())]);
        let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
        for path in ["", "inner", "inner/deeper"] {
            assert!(
                !observer.observes(&directory.join(path)),
                "{replaced} {path}"
            );
            fs::write(outside.join(path).join("late.txt"), "late").unwrap();
        }
        assert_no_event_before(&observer, &repository.join("marker"), "late.txt").await;
        observer.close();
    }
}

#[tokio::test]
async fn a_failed_look_below_new_watches_still_removes_the_watch_of_a_late_link() {
    let (_root, repository, outside) = repository_beside_a_folder();
    let plan = plan(&repository, &[]);
    let locked = repository.join("specs/other/locked");
    let unreadable = locked.clone();
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| WorkingTree.project(path)),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                if path == unreadable {
                    return Err(SourceError::Io {
                        operation: "list",
                        path: path.into(),
                        source: io::ErrorKind::PermissionDenied.into(),
                    });
                }
                WorkingTree.children(path)
            })),
    )));
    let factory = paused([]);
    let observer = NativeObserver::with_factory(tree, &plan, factory.clone()).unwrap();
    let directory = repository.join("specs/cards");
    fs::create_dir(&directory).unwrap();
    fs::create_dir(locked.parent().unwrap()).unwrap();
    let replace = replace_with_link(directory, outside.clone());
    factory.late.lock().unwrap().push_back(Box::new(move || {
        replace();
        fs::create_dir(locked).unwrap();
    }));
    assert!(observer.rescan(&plan).is_err());
    fs::write(outside.join("late.txt"), "late").unwrap();
    assert_no_event_before(&observer, &repository.join("marker"), "late.txt").await;
    observer.close();
}

#[tokio::test]
async fn a_directory_that_returns_in_place_of_a_late_link_is_observed() {
    let (_root, repository, outside) = repository_beside_a_folder();
    let directory = repository.join("specs/cards");
    fs::create_dir_all(&directory).unwrap();
    let plan = plan(&repository, &[]);
    let returned = directory.clone();
    let factory = paused([
        replace_with_link(directory.clone(), outside.clone()),
        Box::new(move || {
            fs::remove_file(&returned).unwrap();
            fs::create_dir(returned).unwrap();
        }),
    ]);
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
    assert!(observer.observes(&directory));
    fs::write(outside.join("outside.txt"), "late").unwrap();
    assert_no_event_before(&observer, &directory.join("late.txt"), "outside.txt").await;
    observer.close();
}

/// The link leads to a directory that has a watch under its real path or under the path of a
/// linked root. The path that becomes a link lies in the repository or in a dependency folder.
#[tokio::test]
async fn a_watched_directory_that_a_late_link_leads_to_keeps_its_watch() {
    for (replaced, target, watched) in [
        ("repo/specs/cards", "repo/assets/icons", "repo/assets/icons"),
        ("repo/specs/cards", "outside/inner", "repo/linked/inner"),
        ("outside/package", "repo/assets/icons", "repo/assets/icons"),
    ] {
        let (_root, repository, outside) = repository_beside_a_folder();
        let parent = outside.parent().unwrap();
        let mut plan = plan(&repository, &["linked/inner"]);
        symlink(&outside, repository.join("linked")).unwrap();
        plan.resources(&BTreeSet::from(["assets/icons/logo.svg".into()]));
        let module = outside
            .join("package/index.js")
            .to_str()
            .unwrap()
            .to_owned();
        plan.resolution(
            &BTreeSet::from([module.clone()]),
            &BTreeMap::new(),
            &BTreeMap::from([(module, outside.clone())]),
            Some(&parent.join("cache")),
            None,
        );
        for directory in [replaced, target] {
            fs::create_dir_all(parent.join(directory)).unwrap();
        }
        let replace = replace_with_link(parent.join(replaced), parent.join(target));
        let factory = if replaced.starts_with("outside") {
            paused([Box::new(|| {}), replace])
        } else {
            paused([replace])
        };
        let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
        assert!(!observer.observes(&parent.join(replaced)), "{replaced}");
        fs::write(parent.join(target).join("late.txt"), "late").unwrap();
        wait(
            &observer,
            Path::new(watched).join("late.txt").to_str().unwrap(),
        )
        .await;
        observer.close();
    }
}

#[tokio::test]
async fn a_root_below_a_link_keeps_its_watches() {
    let (_root, repository, outside) = repository_beside_a_folder();
    let plan = plan(&repository, &["linked/inner"]);
    symlink(&outside, repository.join("linked")).unwrap();
    let observer = NativeObserver::new(Arc::new(WorkingTree), &plan).unwrap();
    fs::create_dir(outside.join("inner/added")).unwrap();
    observer.rescan(&plan).unwrap();
    for directory in ["deeper", "added"] {
        let file = Path::new("inner").join(directory).join("late.txt");
        fs::write(outside.join(&file), "late").unwrap();
        wait(&observer, Path::new("linked").join(file).to_str().unwrap()).await;
    }
    observer.close();
}
