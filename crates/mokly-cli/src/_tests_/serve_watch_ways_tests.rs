//! Serve follows the links to the folder of a template import, and a module that makes the same link
//! again in each run starts no rebuild.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::WatchConfig;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::observer::ObserverMock;
use mokly_watch::plan::{Plan, TemplateWays};
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use super::{changed, failed, route, unobserved, ways};
use crate::serve_watch::serve_watch_tests::config;
use crate::serve_watch_events::drain;
use crate::serve_watch_files::{NativeObservers, Observers};
use crate::serve_watch_state::{self, State};

/// A repository whose template import writes `links/cur`, which leads to `v1`.
pub(crate) struct Project {
    folder: TempDir,
    pub(crate) root: PathBuf,
    pub(crate) files: NativeObservers,
    pub(crate) state: Arc<Mutex<State>>,
    events: Arc<Mutex<Vec<Event>>>,
}

/// The observer watches each folder, apart from those that `gap` names.
pub(crate) fn project(gap: &'static str) -> Project {
    ruled(gap, None)
}

pub(crate) fn ruled(gap: &'static str, rules: Option<WatchConfig>) -> Project {
    let folder = tempfile::tempdir().unwrap();
    let root = folder.path().canonicalize().unwrap().join("repo");
    for name in ["links", "v1", "v2", "specs"] {
        fs::create_dir_all(root.join(name)).unwrap();
    }
    symlink("../v1", root.join("links/cur")).unwrap();
    let events = Arc::new(Mutex::new(Vec::<Event>::new()));
    let (taken, replayed) = (events.clone(), events.clone());
    let observer = Unimock::new((
        ObserverMock::take
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let events = std::mem::take(&mut *taken.lock().unwrap());
                events.into_iter().map(Ok).collect()
            })),
        ObserverMock::replay
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, events| {
                let events = events.into_iter().map(Result::unwrap);
                replayed.lock().unwrap().extend(events);
            })),
        ObserverMock::observes
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| !path.ends_with(gap))),
        ObserverMock::missing
            .each_call(matching!(_))
            .returns(BTreeSet::new()),
        ObserverMock::replace
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::rescan
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::recover
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
    ))
    .no_verify_in_drop();
    let files = NativeObservers(Arc::new(WorkingTree));
    let mut config = config("specs");
    config.repo_root.clone_from(&root);
    config.file = root.join("mokly.config.json");
    config.roots[0].directory = root.join("specs");
    config.roots[0].identity = root.join("specs");
    config.input.watch = rules;
    let mut plan = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
    let starts = BTreeMap::from([(root.join("links/cur"), root.join("v1"))]);
    plan.follow_templates(&ways(&starts, &files));
    let state = State::new(plan, Arc::new(observer), files.now(), Default::default());
    Project {
        folder,
        root,
        files,
        state: Arc::new(Mutex::new(state)),
        events,
    }
}

impl Project {
    pub(crate) fn at(&self, path: &str) -> PathBuf {
        self.root.join(path)
    }

    fn relink(&self, target: &str) {
        fs::remove_file(self.at("links/cur")).unwrap();
        symlink(target, self.at("links/cur")).unwrap();
    }

    /// The action that a change of `path` starts.
    pub(crate) fn action(&self, path: &str, kind: Kind) -> Option<Action> {
        let event = Event::new(self.at(path), kind);
        self.events.lock().unwrap().push(event);
        self.drained()
    }

    pub(crate) fn drained(&self) -> Option<Action> {
        let (accepted, errors, _) = drain(self.state.clone(), &self.files);
        assert!(errors.is_empty());
        accepted.into_iter().map(|(_, action)| action).max()
    }

    fn places(&self, written: &Path) -> BTreeMap<PathBuf, Option<PathBuf>> {
        route(written, &self.files).places
    }

    fn fail(&self) {
        serve_watch_state::failed(&self.state, None, &[], &self.files);
    }
}

#[test]
fn a_link_to_another_folder_starts_a_rebuild_and_the_same_link_again_starts_none() {
    let project = project("nowhere");
    let link = |kind| project.action("links/cur", kind);
    project.relink("../v1");
    assert_eq!(link(Kind::Membership), None);
    assert_eq!(project.action("links", Kind::Directory), None);
    assert_eq!(project.action("links/notes", Kind::Membership), None);
    project.relink("../v2");
    assert_eq!(link(Kind::Membership), Some(Action::Rebuild));
    assert_eq!(link(Kind::File), Some(Action::Rebuild));
    let above = project.action("links", Kind::Directory);
    assert_eq!(above, Some(Action::Rebuild));
    fs::remove_file(project.at("links/cur")).unwrap();
    assert_eq!(link(Kind::Membership), Some(Action::Rebuild));
    fs::create_dir(project.at("links/cur")).unwrap();
    assert_eq!(link(Kind::Directory), Some(Action::Rebuild));
}

#[test]
fn another_link_in_each_rebuild_starts_one_rebuild_only() {
    let project = project("nowhere");
    let mut started = Vec::new();
    for target in ["../v2", "../v3", "../v2"] {
        project.state.lock().unwrap().ended = true;
        project.relink(target);
        started.push(project.action("links/cur", Kind::Membership).is_some());
    }
    assert_eq!(started, [true, false, false]);
}

#[test]
fn a_link_that_changed_before_its_watch_gives_an_event() {
    let project = project("links");
    let plan = project.state.lock().unwrap().plan.clone();
    let observer = project.state.lock().unwrap().observer.clone();
    let unobserved = unobserved(&plan, observer.as_ref());
    let events = || changed(&unobserved, &project.files).collect::<Vec<_>>();
    assert!(events().is_empty());
    project.relink("../v2");
    let [event] = &events()[..] else {
        panic!("one event for the link");
    };
    assert_eq!(event.path, project.at("links/cur"));
}

#[test]
fn after_a_failure_the_folder_that_a_link_leads_to_starts_a_rebuild_when_it_comes() {
    let project = project("nowhere");
    project.relink("../late/v3");
    project.state.lock().unwrap().failed = true;
    failed(&project.state, &project.files);
    assert_eq!(project.action("other", Kind::Directory), None);
    fs::create_dir(project.at("late")).unwrap();
    let action = project.action("late", Kind::Directory);
    assert_eq!(action, Some(Action::Rebuild));
    failed(&project.state, &project.files);
    assert_eq!(project.action("late/notes", Kind::Membership), None);
    fs::create_dir(project.at("late/v3")).unwrap();
    let action = project.action("late/v3", Kind::Directory);
    assert_eq!(action, Some(Action::Rebuild));
}

#[test]
fn a_repair_of_a_circle_of_links_starts_a_rebuild() {
    let project = project("nowhere");
    symlink("hop", project.at("hop")).unwrap();
    project.relink("../hop");
    project.fail();
    fs::remove_file(project.at("hop")).unwrap();
    symlink("v2", project.at("hop")).unwrap();
    let action = project.action("hop", Kind::Membership);
    assert_eq!(action, Some(Action::Rebuild));
}

#[test]
fn a_repair_during_a_failed_rebuild_starts_the_next_one() {
    for gap in ["nowhere", "links"] {
        let project = project(gap);
        let begin = || serve_watch_state::begin(&project.state, &project.files);
        project.relink("../late");
        begin();
        project.fail();
        assert_eq!(project.drained(), None, "nothing changed");
        begin();
        project.relink("../v2");
        project.fail();
        assert_eq!(project.drained(), Some(Action::Rebuild), "{gap}");
        begin();
        project.relink("../v1");
        project.fail();
        assert_eq!(project.drained(), None, "a module makes each link");
    }
}

#[test]
fn a_folder_in_place_of_a_link_before_the_first_watch_gives_an_event() {
    let project = project("links");
    fs::remove_file(project.at("links/cur")).unwrap();
    fs::create_dir(project.at("links/cur")).unwrap();
    let starts = BTreeMap::from([(project.at("links/cur"), project.at("v1"))]);
    let observer = {
        let mut state = project.state.lock().unwrap();
        state.plan.follow_templates(&ways(&starts, &project.files));
        state.observer.clone()
    };
    let plan = project.state.lock().unwrap().plan.clone();
    let unobserved = unobserved(&plan, observer.as_ref());
    observer.replay(changed(&unobserved, &project.files).map(Ok).collect());
    assert_eq!(project.drained(), Some(Action::Rebuild));
}

#[test]
fn a_link_with_other_letters_on_the_disk_starts_a_rebuild() {
    let project = project("nowhere");
    project.relink("../v2");
    let action = project.action("links/CUR", Kind::Membership);
    assert_eq!(action, Some(Action::Rebuild));
}

#[test]
fn a_route_holds_each_link_and_the_first_missing_entry() {
    let project = project("nowhere");
    let link = |target: &str, file: &str| symlink(target, project.at(file)).unwrap();
    link("links/cur/../v2", "above");
    link("circle", "circle");
    link("gone/deep", "dangling");
    symlink(project.at("v1"), project.folder.path().join("outside")).unwrap();
    link("../outside", "through");
    let places = |written: &str| {
        let places = project.places(&project.at(written));
        let places = places.into_iter().map(|(place, target)| {
            let place = place.strip_prefix(&project.root).map(Path::to_owned);
            (place.unwrap_or_default(), target.unwrap_or_default())
        });
        places.collect::<Vec<_>>()
    };
    let pair = |place: &str, target: &str| (place.into(), target.into());
    assert_eq!(places("v1"), []);
    assert_eq!(
        places("above"),
        [pair("above", "links/cur/../v2"), pair("links/cur", "../v1")]
    );
    assert_eq!(
        places("dangling/below"),
        [pair("dangling", "gone/deep"), pair("gone", "")]
    );
    assert_eq!(places("circle"), [pair("circle", "circle")]);
    link("late/../circle", "stopped");
    assert_eq!(
        places("stopped"),
        [
            pair("circle", "circle"),
            pair("late", ""),
            pair("stopped", "late/../circle")
        ],
        "the platform stops at the missing entry"
    );
    let through = places("through");
    assert_eq!(through.len(), 2, "the link outside counts too");
    let ways: TemplateWays = ways(
        &BTreeMap::from([(project.at("through"), project.at("v1"))]),
        &project.files,
    );
    let mut plan = project.state.lock().unwrap().plan.clone();
    plan.follow_templates(&ways);
    let watched: Vec<_> = plan.places(&ways[&project.at("through")]).collect();
    assert_eq!(watched, [&project.at("through")]);
}
