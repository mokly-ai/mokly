//! A new match of a template import starts a rebuild, and a plugin that writes one in each
//! rebuild does not start a loop.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use mokly_catalogue::template_imports::{TemplateFolder, TemplatePattern};
use mokly_model::build_state::BuildDiagnostic;
use mokly_watch::event::{Action, Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use mokly_watch::plan::{Entry, Plan};
use unimock::{MockFn, Unimock, matching};

use crate::serve_watch::serve_watch_tests::{config, watch};
use crate::serve_watch::{WatchInputs, WatchedInputs};
use crate::serve_watch_files::ObserversMock;

/// The folder `kit` of a template import, whose bundle holds `a.js` and reads the folder `c`.
pub(crate) fn kit() -> TemplateFolder {
    TemplateFolder {
        start: "/repo/kit".into(),
        below: String::new(),
        pattern: Arc::new(TemplatePattern::new(r"^(?:[^/]*(?:/|$))*[^/]*\.js$", true)),
        files: ["a.js".into()].into(),
        folders: ["c".into()].into(),
    }
}

/// `new` and `c` are folders, and `gone.js` is absent. Each other path is a file.
pub(crate) fn entry(path: &Path) -> Entry {
    let name = path.file_name().unwrap();
    let folder = name == "new" || name == "c";
    Entry {
        file: !folder && name != "gone.js",
        folder,
    }
}

struct Watched {
    watch: Arc<WatchedInputs>,
    events: Arc<Mutex<Vec<Event>>>,
}

fn watched() -> Watched {
    let events = Arc::new(Mutex::new(Vec::<Event>::new()));
    let taken = events.clone();
    let observer = Unimock::new((
        ObserverMock::take
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                std::mem::take(&mut *taken.lock().unwrap())
                    .into_iter()
                    .map(Ok)
                    .collect()
            })),
        ObserverMock::rescan
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::recover
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
    ))
    .no_verify_in_drop();
    let now = SystemTime::UNIX_EPOCH + Duration::from_secs(60);
    let files = Unimock::new((
        ObserversMock::now.each_call(matching!()).returns(now),
        ObserversMock::touched
            .each_call(matching!(_))
            .returns(Some(now)),
        ObserversMock::renamed
            .each_call(matching!(_))
            .returns(Some(now)),
        ObserversMock::modified
            .each_call(matching!(_))
            .returns(Some(now)),
        ObserversMock::entry
            .each_call(matching!(_))
            .answers(&|_, path| entry(path)),
    ))
    .no_verify_in_drop();
    let watch = watch(Arc::new(observer), files);
    let mut plan = Plan::new(&config("src"), &[], &[], &BTreeSet::new()).unwrap();
    plan.templates(
        &BTreeMap::from([("kit".into(), vec![kit()])]),
        &BTreeMap::new(),
        None,
        None,
    );
    watch.state.lock().unwrap().plan = plan;
    Watched { watch, events }
}

impl Watched {
    /// The action that a change of `path` starts.
    async fn action(&self, path: &str, kind: Kind) -> Option<Action> {
        let event = Event::new(Path::new("/repo").join(path), kind);
        self.events.lock().unwrap().push(event);
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        self.watch.drain(&mut batch, reporter).await;
        batch.action
    }

    /// The action that a change of `path` starts when it came during a rebuild.
    async fn during(&self, path: &str, kind: Kind) -> Option<Action> {
        self.watch.state.lock().unwrap().ended = true;
        self.action(path, kind).await
    }
}

#[tokio::test]
async fn only_another_match_or_folder_starts_a_rebuild() {
    let watched = watched();
    for (path, kind, starts) in [
        ("kit/b.js", Kind::Membership, true),
        ("kit/b.js", Kind::File, true),
        ("kit/new", Kind::Directory, true),
        ("kit/a.js", Kind::File, false),
        ("kit/gone.js", Kind::Membership, false),
        ("kit/notes.txt", Kind::Membership, false),
        ("kit/c", Kind::File, false),
        ("other/b.js", Kind::Membership, false),
    ] {
        let action = watched.action(path, kind).await;
        assert_eq!(action, starts.then_some(Action::Rebuild), "{path} {kind:?}");
    }
}

#[tokio::test]
async fn a_new_match_in_each_rebuild_starts_one_rebuild_only() {
    let watched = watched();
    let mut started = Vec::new();
    for name in ["kit/1.js", "kit/2.js", "kit/new"] {
        started.push(watched.during(name, Kind::Membership).await.is_some());
    }
    assert_eq!(started, [true, false, false]);
    let action = watched.action("kit/b.js", Kind::Membership).await;
    assert_eq!(action, Some(Action::Rebuild), "a change after the rebuild");
}

#[tokio::test]
async fn a_write_in_one_lookup_leaves_the_first_change_of_another() {
    let watched = watched();
    let inner = TemplateFolder {
        start: "/repo/kit/c".into(),
        files: BTreeSet::new(),
        folders: BTreeSet::new(),
        ..kit()
    };
    let outer = TemplateFolder {
        start: "/repo/kit".into(),
        below: "c/".into(),
        ..inner.clone()
    };
    watched.watch.state.lock().unwrap().plan.templates(
        &BTreeMap::from([("kit/c".into(), vec![outer, inner])]),
        &BTreeMap::new(),
        None,
        None,
    );
    let mut started = Vec::new();
    for name in ["kit/1.js", "kit/c/2.js", "kit/c/3.js"] {
        started.push(watched.during(name, Kind::Membership).await.is_some());
    }
    assert_eq!(started, [true, true, false]);
}

#[tokio::test]
async fn after_a_failure_only_a_match_of_a_template_folder_is_a_retry() {
    let watched = watched();
    let failure = BuildDiagnostic {
        code: "build-invalid".into(),
        text: "broken".into(),
    };
    watched.watch.failed(None, &[failure]);
    let mut started = Vec::new();
    for path in ["kit/notes.txt", "kit/b.js"] {
        started.push(watched.action(path, Kind::Membership).await.is_some());
    }
    assert_eq!(started, [false, true]);
}
