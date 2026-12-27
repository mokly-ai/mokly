//! Links that lead a root out of the folder that admits it, and the events of a rejected folder.
#![cfg(unix)]

use std::collections::{BTreeSet, VecDeque};
use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::event::{Event, Kind};
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use delivered::{Delivered, RecordedFactory};
use paused::{Step, paused, plan};

#[path = "support/delivered.rs"]
mod delivered;
#[path = "support/paused.rs"]
mod paused;

fn replace_with_link(directory: PathBuf, target: PathBuf) -> Step {
    Box::new(|| {
        fs::remove_dir_all(&directory).unwrap();
        symlink(target, directory).unwrap();
    })
}

/// Makes the next look of `observer` renew every watch, as after a lost event.
fn renew(observer: &NativeObserver, plan: &Plan) {
    observer.replay(vec![Ok(Event {
        path: plan.repository.clone(),
        kind: Kind::Directory,
    })]);
    observer.take();
}

const ROOT: &str = r#"{"roots":[{"dir":"before/inner"}]}"#;
const RULE: &str = r#"{"watch":{"rules":[{"action":"rebuild","paths":["before/inner/**"]}]}}"#;

/// The plan of `config` for a repository whose folder `before/inner` holds `deeper`.
fn configured(repository: &Path, config: &str) -> Plan {
    fs::create_dir_all(repository.join("before/inner/deeper")).unwrap();
    fs::create_dir_all(repository.join("specs")).unwrap();
    fs::write(repository.join("mokly.config.json"), config).unwrap();
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader.load(repository, None).unwrap();
    Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap()
}

/// When the folder above the root becomes a link.
#[derive(Clone, Copy, Debug)]
enum Moment {
    BeforeTheScan,
    DuringTheRegistration,
    /// The folder is absent during the scan.
    AfterTheScan,
    DuringTheNextRegistration,
}

/// The observer of a repository whose root `before/inner` reaches `target` from `moment` on, and
/// the number of its registration batches.
fn linked(
    repository: &Path,
    config: &str,
    target: PathBuf,
    moment: Moment,
) -> (NativeObserver, usize) {
    let plan = configured(repository, config);
    let before = repository.join("before");
    let replace = replace_with_link(before.clone(), target.clone());
    let nothing = || Box::new(|| {}) as Step;
    let mut steps = VecDeque::new();
    match moment {
        Moment::BeforeTheScan => replace(),
        Moment::DuringTheRegistration => steps.push_back(replace),
        Moment::AfterTheScan => {
            fs::remove_dir_all(&before).unwrap();
            steps.push_back(Box::new(|| symlink(target, before).unwrap()));
        }
        Moment::DuringTheNextRegistration => steps.extend([nothing(), replace]),
    }
    steps.resize_with(9, nothing);
    let factory = paused(steps);
    let left = factory.late.clone();
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
    if matches!(moment, Moment::DuringTheNextRegistration) {
        renew(&observer, &plan);
        observer.rescan(&plan).unwrap();
    }
    let batches = 9 - left.lock().unwrap().len();
    (observer, batches)
}

#[test]
fn a_root_behind_a_late_link_is_observed_only_inside_the_repository() {
    for (name, config) in [("configured root", ROOT), ("rule root", RULE)] {
        for (moment, outside, inside) in [
            (Moment::BeforeTheScan, 1, 1),
            (Moment::DuringTheRegistration, 2, 2),
            (Moment::AfterTheScan, 1, 2),
            (Moment::DuringTheNextRegistration, 3, 3),
        ] {
            for (target, observed, expected) in
                [("outside", false, outside), ("repo/moved", true, inside)]
            {
                let root = tempfile::tempdir().unwrap();
                let parent = root.path().canonicalize().unwrap();
                fs::create_dir_all(parent.join(target).join("inner/deeper")).unwrap();
                let repository = parent.join("repo");
                let (observer, batches) = linked(&repository, config, parent.join(target), moment);
                let watched = ["inner", "inner/deeper"]
                    .map(|path| observer.observes(&repository.join("before").join(path)));
                let case = format!("{name} {target} {moment:?}");
                assert_eq!((watched, batches), ([observed; 2], expected), "{case}");
                observer.close();
            }
        }
    }
}

/// An observer of a repository whose folder `specs/cards` becomes a link in the next look.
struct Replaced {
    _root: tempfile::TempDir,
    outside: PathBuf,
    cards: PathBuf,
    plan: Plan,
    observer: NativeObserver,
    steps: Arc<Mutex<VecDeque<Step>>>,
    delivered: Arc<Delivered>,
}

/// `cards` exists when the observer attaches only if it holds `file`.
fn replaced(file: Option<&str>) -> Replaced {
    let root = tempfile::tempdir().unwrap();
    let parent = root.path().canonicalize().unwrap();
    let outside = parent.join("outside");
    fs::create_dir(&outside).unwrap();
    let plan = plan(&parent.join("repo"), &["content"]);
    fs::create_dir(plan.repository.join("content")).unwrap();
    let cards = plan.repository.join("specs/cards");
    if let Some(file) = file {
        fs::create_dir(&cards).unwrap();
        fs::write(cards.join(file), "old").unwrap();
    }
    let factory = paused([]);
    let steps = factory.late.clone();
    let delivered = Arc::<Delivered>::default();
    let factory = Arc::new(RecordedFactory {
        factory,
        delivered: delivered.clone(),
    });
    let observer = NativeObserver::with_factory(Arc::new(WorkingTree), &plan, factory).unwrap();
    Replaced {
        _root: root,
        outside,
        cards,
        plan,
        observer,
        steps,
        delivered,
    }
}

impl Replaced {
    /// The paths of the pending events after a look that takes `steps`.
    fn pending(&self, steps: impl IntoIterator<Item = Step>) -> BTreeSet<PathBuf> {
        self.steps.lock().unwrap().extend(steps);
        self.observer.rescan(&self.plan).unwrap();
        let events = self.observer.take().into_iter();
        let paths = events.map(|event| event.unwrap().path).collect();
        self.observer.close();
        paths
    }
}

/// The link leads to an unrelated folder, or to a folder that has a watch under its own path.
#[test]
fn an_event_of_a_rejected_folder_ends_with_its_watch() {
    for watched in [false, true] {
        let replaced = replaced(None);
        let content = replaced.plan.repository.join("content");
        let target = if watched { &content } else { &replaced.outside };
        let (cards, edited) = (replaced.cards.clone(), replaced.cards.join("late.txt"));
        let delivered = replaced.delivered.clone();
        delivered.after(&cards, || fs::create_dir(&cards).unwrap());
        let replace = replace_with_link(cards.clone(), target.clone());
        let (link, first) = (cards.clone(), delivered.clone());
        let (file, late) = (target.join("late.txt"), edited.clone());
        let pending = replaced.pending([
            // The platform ends a watch at the path of a folder whose removal it reports later.
            Box::new(move || first.after(&link, replace)) as Step,
            Box::new(move || {
                delivered.after(&late, || fs::write(&file, "late").unwrap());
                if watched {
                    delivered.wait(&file);
                }
            }),
        ]);
        assert!(pending.contains(&cards), "{pending:?}");
        assert!(!pending.contains(&edited), "{pending:?}");
        let kept = pending.contains(&content.join("late.txt"));
        assert_eq!(kept, watched, "{pending:?}");
    }
}

#[test]
fn a_change_before_a_late_link_replaces_a_watched_folder_stays() {
    let replaced = replaced(Some("removed.txt"));
    let removed = replaced.cards.join("removed.txt");
    renew(&replaced.observer, &replaced.plan);
    let replace = replace_with_link(replaced.cards.clone(), replaced.outside.clone());
    let (delivered, gone) = (replaced.delivered.clone(), removed.clone());
    let pending = replaced.pending([Box::new(move || delivered.after(&gone, replace)) as Step]);
    assert!(pending.contains(&removed), "{pending:?}");
}
