//! Directories that appear, or that a link replaces, between their check and a registration.

use std::collections::{BTreeSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
#[cfg(unix)]
use std::time::Duration;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_watch::backend::{Attachment, DirectoryWatch, NativeEvents, NotifyFactory, WatchFactory};
use mokly_watch::error::Result;
use mokly_watch::event::Action;
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use support::wait;

mod support;

/// One change of the disk.
type Step = Box<dyn FnOnce() + Send>;

/// Pauses each registration batch, and takes the next step in the pause.
struct PausedFactory {
    platform: NotifyFactory,
    late: Arc<Mutex<VecDeque<Step>>>,
}

struct PausedWatch {
    platform: Box<dyn DirectoryWatch>,
    late: Arc<Mutex<VecDeque<Step>>>,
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
    fn update(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Attachment {
        if let Some(step) = self.late.lock().unwrap().pop_front() {
            step();
        }
        self.platform.update(add, remove)
    }
}

fn create(directory: PathBuf) -> Step {
    Box::new(|| fs::create_dir_all(directory).unwrap())
}

/// A factory that takes `steps`.
fn paused(steps: impl IntoIterator<Item = Step>) -> Arc<PausedFactory> {
    Arc::new(PausedFactory {
        platform: NotifyFactory {
            tree: Arc::new(WorkingTree),
        },
        late: Arc::new(Mutex::new(steps.into_iter().collect())),
    })
}

/// A plan for the repository at `root`, with a PostCSS root for each path of `content`.
fn plan(root: &Path, content: &[&str]) -> Plan {
    fs::create_dir_all(root.join("specs")).unwrap();
    fs::write(root.join("mokly.config.json"), "{}").unwrap();
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader.load(root, None).unwrap();
    let content: Vec<_> = content
        .iter()
        .map(|path| DirectoryDependency {
            path: (*path).into(),
            glob: "*.txt".into(),
            origin: PluginInput {
                import: None,
                plugin: "fixture".into(),
                stylesheet: "style.css".into(),
            },
        })
        .collect();
    Plan::new(&config, &[], &content, &BTreeSet::new()).unwrap()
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

/// The repository `repo`, the unrelated folder `outside`, and the canonical path of both.
#[cfg(unix)]
fn repository_beside_a_folder() -> (tempfile::TempDir, PathBuf, PathBuf) {
    let root = tempfile::tempdir().unwrap();
    let parent = root.path().canonicalize().unwrap();
    let outside = parent.join("outside");
    fs::create_dir_all(outside.join("inner/deeper")).unwrap();
    (root, parent.join("repo"), outside)
}

#[cfg(unix)]
fn replace_with_link(directory: PathBuf, target: PathBuf) -> Step {
    Box::new(|| {
        fs::remove_dir_all(&directory).unwrap();
        std::os::unix::fs::symlink(target, directory).unwrap();
    })
}

#[cfg(unix)]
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
        fs::write(repository.join("marker"), "last").unwrap();
        let mut seen = Vec::new();
        while !seen.iter().any(|path: &PathBuf| path.ends_with("marker")) {
            tokio::time::timeout(Duration::from_secs(15), observer.changed())
                .await
                .unwrap();
            seen.extend(observer.take().into_iter().map(|event| event.unwrap().path));
        }
        assert!(
            !seen.iter().any(|path| path.ends_with("late.txt")),
            "{replaced}: {seen:?}"
        );
        observer.close();
    }
}

#[cfg(unix)]
#[tokio::test]
async fn a_watched_directory_that_a_late_link_leads_to_keeps_its_watch() {
    let (_root, repository, _) = repository_beside_a_folder();
    let directory = repository.join("specs/cards");
    let icons = repository.join("assets/icons");
    fs::create_dir_all(&directory).unwrap();
    fs::create_dir_all(&icons).unwrap();
    let mut plan = plan(&repository, &[]);
    plan.resources(&BTreeSet::from(["assets/icons/logo.svg".into()]));
    let factory = paused([replace_with_link(directory, icons.clone())]);
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
    fs::write(icons.join("logo.svg"), "late").unwrap();
    wait(&observer, "assets/icons/logo.svg").await;
    observer.close();
}

#[cfg(unix)]
#[tokio::test]
async fn a_root_below_a_link_keeps_its_watches() {
    let (_root, repository, outside) = repository_beside_a_folder();
    let plan = plan(&repository, &["linked/inner"]);
    std::os::unix::fs::symlink(&outside, repository.join("linked")).unwrap();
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
