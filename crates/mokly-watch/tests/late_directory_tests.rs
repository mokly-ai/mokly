//! Directories that appear between their check and the registration of their parent.

use std::collections::BTreeSet;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::event::Action;
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use paused::{Step, paused, plan};
use support::wait;

#[path = "support/paused.rs"]
mod paused;
mod support;

fn create(directory: PathBuf) -> Step {
    Box::new(|| fs::create_dir_all(directory).unwrap())
}

/// `file` stays absent until the observer attached. Its two parents appear one by one, each
/// after the check for it and before the registration of the directory that holds it.
async fn late_directories(file: &str, required: bool, startup: bool) {
    let root = tempfile::tempdir().unwrap();
    let file = root.path().join(file);
    let inner = file.parent().unwrap();
    let outer = inner.parent().unwrap();
    let configured = plan(root.path(), &[]);
    let mut plan = configured.clone();
    if required {
        plan.resources(&BTreeSet::from(["assets/icons/small/logo.svg".into()]));
    }
    let factory = paused([]);
    let attach = |plan: &Plan| {
        NativeObserver::with_factory(Arc::new(WorkingTree), plan, factory.clone()).unwrap()
    };
    let started = (!startup).then(|| attach(&configured));
    fs::create_dir_all(outer.parent().unwrap()).unwrap();
    let steps = [create(outer.to_owned()), create(inner.to_owned())];
    factory.late.lock().unwrap().extend(steps);
    let observer = match started {
        Some(observer) if required => {
            observer.replace(&plan).unwrap();
            observer
        }
        Some(observer) => {
            observer.rescan(&plan).unwrap();
            observer
        }
        None => attach(&plan),
    };
    fs::create_dir_all(inner).unwrap();
    fs::write(&file, "late").unwrap();
    let event = wait(&observer, file.file_name().unwrap().to_str().unwrap()).await;
    assert!(plan.classify(&event).is_some());
    observer.close();
}

#[tokio::test]
async fn directories_that_appear_during_the_attachment_of_a_required_file_are_observed() {
    for startup in [true, false] {
        late_directories("assets/icons/small/logo.svg", true, startup).await;
    }
}

#[tokio::test]
async fn directories_that_appear_during_the_attachment_of_a_root_are_observed() {
    for startup in [true, false] {
        late_directories("specs/new/cards/small/home.screen.html", false, startup).await;
    }
}

#[tokio::test]
async fn a_root_that_appears_during_the_attachment_is_observed() {
    let root = tempfile::tempdir().unwrap();
    let plan = plan(root.path(), &["content"]);
    let factory = paused([create(root.path().join("content"))]);
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
    fs::write(root.path().join("content/late.txt"), "late").unwrap();
    let event = wait(&observer, "late.txt").await;
    assert_eq!(plan.classify(&event), Some(Action::Rebuild));
    observer.close();
}
