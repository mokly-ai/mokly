//! Directories that appear between their check and the registration of their parent.

use std::collections::{BTreeSet, VecDeque};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_watch::backend::{DirectoryWatch, NativeEvents, NotifyFactory, WatchFactory};
use mokly_watch::error::Result;
use mokly_watch::event::Action;
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use support::wait;

mod support;

/// Pauses each registration batch, and creates the next directory in the pause.
struct PausedFactory {
    platform: NotifyFactory,
    late: Arc<Mutex<VecDeque<PathBuf>>>,
}

struct PausedWatch {
    platform: Box<dyn DirectoryWatch>,
    late: Arc<Mutex<VecDeque<PathBuf>>>,
}

impl WatchFactory for PausedFactory {
    fn create(&self, events: Arc<dyn NativeEvents>) -> Result<Box<dyn DirectoryWatch>> {
        Ok(Box::new(PausedWatch {
            platform: self.platform.create(events)?,
            late: self.late.clone(),
        }))
    }
}

impl DirectoryWatch for PausedWatch {
    fn update(
        &mut self,
        add: &BTreeSet<PathBuf>,
        remove: &BTreeSet<PathBuf>,
    ) -> Result<BTreeSet<PathBuf>> {
        if let Some(directory) = self.late.lock().unwrap().pop_front() {
            fs::create_dir_all(directory).unwrap();
        }
        self.platform.update(add, remove)
    }
}

/// `file` stays absent until the observer attached. Its two parents appear one by one, each
/// after the check for it and before the registration of the directory that holds it.
async fn late_directories(file: &str, required: bool, startup: bool) {
    let root = tempfile::tempdir().unwrap();
    let file = root.path().join(file);
    let inner = file.parent().unwrap();
    let outer = inner.parent().unwrap();
    fs::create_dir(root.path().join("specs")).unwrap();
    fs::write(root.path().join("mokly.config.json"), "{}").unwrap();
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader.load(root.path(), None).unwrap();
    let configured = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
    let mut plan = configured.clone();
    if required {
        plan.resources(&BTreeSet::from(["assets/icons/small/logo.svg".into()]));
    }
    let late = Arc::new(Mutex::new(VecDeque::new()));
    let factory = Arc::new(PausedFactory {
        platform: NotifyFactory {
            tree: Arc::new(WorkingTree),
        },
        late: late.clone(),
    });
    let attach = |plan: &Plan| {
        NativeObserver::with_factory(Arc::new(WorkingTree), plan, factory.clone()).unwrap()
    };
    let started = (!startup).then(|| attach(&configured));
    fs::create_dir_all(outer.parent().unwrap()).unwrap();
    late.lock()
        .unwrap()
        .extend([outer.to_owned(), inner.to_owned()]);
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
    fs::create_dir(root.path().join("specs")).unwrap();
    fs::write(root.path().join("mokly.config.json"), "{}").unwrap();
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader.load(root.path(), None).unwrap();
    let content = [DirectoryDependency {
        path: "content".into(),
        glob: "*.txt".into(),
        origin: PluginInput {
            import: None,
            plugin: "fixture".into(),
            stylesheet: "style.css".into(),
        },
    }];
    let plan = Plan::new(&config, &[], &content, &BTreeSet::new()).unwrap();
    let factory = Arc::new(PausedFactory {
        platform: NotifyFactory {
            tree: Arc::new(WorkingTree),
        },
        late: Arc::new(Mutex::new(VecDeque::from([root.path().join("content")]))),
    });
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
    fs::write(root.path().join("content/late.txt"), "late").unwrap();
    let event = wait(&observer, "late.txt").await;
    assert_eq!(plan.classify(&event), Some(Action::Rebuild));
    observer.close();
}
