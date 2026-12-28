//! A folder that moves into place at a watch root or above it starts a rebuild without a loop.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use mokly_catalogue::config_types::{ResolvedConfig, WatchAction, WatchConfig, WatchRule};
use mokly_model::build_state::BuildDiagnostic;
use mokly_watch::event::{Action, Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use mokly_watch::plan::Plan;
use unimock::{MockFn, Unimock, matching};

use crate::serve_watch::serve_watch_coverage_tests::adoptable;
use crate::serve_watch::serve_watch_tests::{config, prepared, watch};
use crate::serve_watch::{WatchInputs, WatchedInputs};
use crate::serve_watch_files::ObserversMock;

/// The one source root. No file below it is an input yet.
pub(crate) const ROOT: &str = "group/content";

#[derive(Default)]
pub(crate) struct Disk {
    now: u64,
    /// The time of the last move of each folder.
    moved: u64,
    /// The own time of a moved folder, which can be ahead of the clock.
    pub(crate) own: u64,
    /// The time that a plugin keeps for each file and folder.
    pub(crate) kept: Option<u64>,
    /// The folder that `linked` leads to.
    pub(crate) target: String,
    /// Whether a watch goes on when another folder takes its path.
    pub(crate) follows: bool,
    /// The watched folders.
    pub(crate) watched: BTreeSet<PathBuf>,
    /// The new folders that the next scan watches.
    pub(crate) appeared: Vec<PathBuf>,
    events: Vec<Event>,
}

pub(crate) struct Moving {
    pub(crate) watch: Arc<WatchedInputs>,
    pub(crate) disk: Arc<Mutex<Disk>>,
}

fn time(seconds: u64) -> SystemTime {
    SystemTime::UNIX_EPOCH + Duration::new(seconds, 1)
}

/// One source root, and a rule for the folder `linked`.
fn ruled() -> ResolvedConfig {
    let mut config = config(ROOT);
    config.input.watch = Some(WatchConfig {
        debounce_ms: None,
        rules: Some(vec![WatchRule {
            action: WatchAction::Rebuild,
            paths: vec!["linked/**".into()],
        }]),
    });
    config
}

impl Moving {
    pub(crate) fn new() -> Self {
        let disk = Arc::new(Mutex::new(Disk {
            now: 60,
            target: "real".into(),
            ..Disk::default()
        }));
        let [
            taken,
            clock,
            renamed,
            touched,
            linked,
            watched,
            left,
            scanned,
        ] = [(); 8].map(|()| disk.clone());
        let observer = Unimock::new((
            ObserverMock::observes.each_call(matching!(_)).returns(true),
            ObserverMock::watched
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| watched.lock().unwrap().watched.clone())),
            ObserverMock::left_behind
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    let disk = left.lock().unwrap();
                    let watched = disk.watched.iter().filter(|_| !disk.follows);
                    let below = watched.filter(|folder| folder.starts_with(path));
                    below.cloned().collect()
                })),
            ObserverMock::replace
                .each_call(matching!(_))
                .answers(&|_, _| Ok(())),
            ObserverMock::rescan
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    let disk = &mut *scanned.lock().unwrap();
                    disk.watched.extend(disk.appeared.drain(..));
                    Ok(())
                })),
            ObserverMock::take
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    let events = std::mem::take(&mut taken.lock().unwrap().events);
                    events.into_iter().map(Ok).collect()
                })),
        ))
        .no_verify_in_drop();
        let files = Unimock::new((
            ObserversMock::now
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| time(clock.lock().unwrap().now))),
            ObserversMock::renamed
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    let disk = renamed.lock().unwrap();
                    Some(time(disk.kept.unwrap_or(disk.moved)))
                })),
            ObserversMock::touched
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    let disk = touched.lock().unwrap();
                    Some(time(disk.kept.unwrap_or(disk.moved.max(disk.own))))
                })),
            ObserversMock::modified
                .each_call(matching!(_))
                .returns(None),
            ObserversMock::identity
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    Ok(Some(if path == Path::new("/repo/linked") {
                        format!("/repo/{}", linked.lock().unwrap().target).into()
                    } else {
                        path.into()
                    }))
                })),
        ))
        .no_verify_in_drop();
        let watch = watch(Arc::new(observer), files);
        let mut plan = Plan::new(&ruled(), &[], &[], &BTreeSet::new()).unwrap();
        plan.link_rules(&BTreeMap::from([(
            "/repo/linked".into(),
            "/repo/real".into(),
        )]));
        watch.state.lock().unwrap().plan = plan;
        Self { watch, disk }
    }

    pub(crate) fn event(&self, path: &str, kind: Kind) {
        self.change(Event::new(format!("/repo/{path}").into(), kind));
    }

    /// A folder move at `path` that a later change of the folder hides.
    pub(crate) fn hidden(&self, path: &str) {
        self.moved(path, Kind::Modify);
    }

    /// A folder move at `path` before a change of `kind`.
    pub(crate) fn moved(&self, path: &str, kind: Kind) {
        let mut event = Event::new(format!("/repo/{path}").into(), kind);
        event.moved = true;
        self.change(event);
    }

    /// The last generation uses the file `path`.
    pub(crate) fn uses(&self, path: &str) {
        let resource = BTreeSet::from([path.into()]);
        self.watch.state.lock().unwrap().plan.resources(&resource);
    }

    fn change(&self, event: Event) {
        let mut disk = self.disk.lock().unwrap();
        disk.now += 5;
        disk.moved = disk.now;
        disk.events.push(event);
        disk.now += 5;
    }

    /// Run a rebuild that moves `group` in the first of its two preparations.
    fn rebuild(&self, fails: bool) {
        self.rebuild_with(fails, &|| self.event("group", Kind::Directory));
    }

    /// Run a rebuild that makes `change` in the first of its two preparations.
    pub(crate) fn rebuild_with(&self, fails: bool, change: &dyn Fn()) {
        self.watch.begin();
        change();
        self.watch.begin();
        if fails {
            let failure = BuildDiagnostic {
                code: "build-invalid".into(),
                text: "broken".into(),
            };
            return self.watch.failed(None, &[failure]);
        }
        let mut prepared = prepared(ROOT, Unimock::new(adoptable()));
        prepared.config = ruled();
        let candidate = self.watch.candidate(&prepared).unwrap();
        self.watch.clone().adopt(candidate, &prepared);
    }

    /// The action that the changes since the last call start.
    pub(crate) async fn action(&self) -> Option<Action> {
        self.batch().await.action
    }

    pub(crate) async fn batch(&self) -> Batch {
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        self.watch.drain(&mut batch, reporter).await;
        batch
    }
}

#[tokio::test]
async fn a_folder_moved_at_a_root_or_above_it_starts_a_rebuild() {
    let moving = Moving::new();
    for (path, kind, action) in [
        ("group", Kind::Directory, Some(Action::Rebuild)),
        ("group", Kind::Membership, Some(Action::Rebuild)),
        (ROOT, Kind::Membership, Some(Action::Rebuild)),
        ("group", Kind::File, None),
        ("other", Kind::Directory, None),
    ] {
        moving.event(path, kind);
        assert_eq!(moving.action().await, action, "{path} {kind:?}");
    }
    moving.uses("group/logo.svg");
    moving.event("group", Kind::Directory);
    assert_eq!(moving.action().await, Some(Action::Rebuild));
}

/// Rust opens no folder on Windows without extra flags, so only Unix sets its time here.
#[cfg(unix)]
#[test]
fn a_folder_that_keeps_a_later_time_moves_now() {
    use std::fs;

    use crate::serve_watch_files::{NativeObservers, Observers};
    use mokly_catalogue::working_tree::WorkingTree;

    let root = tempfile::tempdir().unwrap();
    let [prepared, moved] = ["prepared", "moved"].map(|name| root.path().join(name));
    let files = NativeObservers(Arc::new(WorkingTree));
    let later = files.now() + Duration::from_secs(3600);
    fs::create_dir(&prepared).unwrap();
    let folder = fs::File::open(&prepared).unwrap();
    folder.set_modified(later).unwrap();
    fs::rename(&prepared, &moved).unwrap();
    assert!(files.renamed(&moved).unwrap() <= files.now());
}

#[tokio::test]
async fn a_folder_that_each_rebuild_moves_starts_one_rebuild_only() {
    let moving = Moving::new();
    moving.disk.lock().unwrap().own = 9_000;
    let mut started = Vec::new();
    for _ in 0..3 {
        moving.rebuild(false);
        started.push(moving.action().await.is_some());
    }
    assert_eq!(started, [true, false, false]);
    moving.event("group", Kind::Directory);
    assert_eq!(moving.action().await, Some(Action::Rebuild));
}

#[tokio::test]
async fn failed_rebuilds_that_move_a_folder_end_too() {
    for (name, period, expected) in [
        ("each rebuild fails", 1, 2),
        ("each second rebuild fails", 2, 4),
    ] {
        let moving = Moving::new();
        let mut rebuilds = 0;
        loop {
            moving.rebuild(rebuilds % period == 0);
            rebuilds += 1;
            if rebuilds > expected || moving.action().await.is_none() {
                break;
            }
        }
        assert_eq!(rebuilds, expected, "{name}");
    }
}
