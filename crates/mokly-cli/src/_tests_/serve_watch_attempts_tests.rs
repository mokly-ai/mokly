//! A write of a failed rebuild starts the next one only until the same failure repeats.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use mokly_model::build_state::BuildDiagnostic;
use mokly_watch::event::{Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use unimock::{MockFn, Unimock, matching};

use crate::serve_watch::serve_watch_state_tests::lookups;
use crate::serve_watch::serve_watch_tests::watch;
use crate::serve_watch::{WatchInputs, WatchedInputs};
use crate::serve_watch_files::ObserversMock;

/// A file that the failure names. Its folder has no other watch.
const NAMED: &str = "gen/target.css";
/// Files of a watched folder that nothing names.
const OUTPUT: &str = "specs/output.txt";
const DATA: &str = "specs/data.json";
/// A source of the adopted candidate.
const INPUT: &str = "specs/home.mockup.tsx";

#[derive(Default)]
struct Disk {
    now: u64,
    events: Vec<Event>,
    /// The time of the last change of each path, and whether a regular file is there.
    files: BTreeMap<PathBuf, (u64, bool)>,
}

struct Attempts {
    watch: Arc<WatchedInputs>,
    disk: Arc<Mutex<Disk>>,
}

fn time(seconds: u64) -> SystemTime {
    SystemTime::UNIX_EPOCH + Duration::new(seconds, 1)
}

impl Attempts {
    fn new() -> Self {
        let disk = Arc::new(Mutex::new(Disk {
            now: 60,
            ..Disk::default()
        }));
        let (taken, clock, touched, modified) =
            (disk.clone(), disk.clone(), disk.clone(), disk.clone());
        let observer = Unimock::new((
            ObserverMock::observes.each_call(matching!(_)).returns(true),
            ObserverMock::replace
                .each_call(matching!(_))
                .answers(&|_, _| Ok(())),
            ObserverMock::rescan
                .each_call(matching!(_))
                .answers(&|_, _| Ok(())),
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
            ObserversMock::touched
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    let disk = touched.lock().unwrap();
                    disk.files.get(path).map(|(seconds, _)| time(*seconds))
                })),
            ObserversMock::modified
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    let disk = modified.lock().unwrap();
                    let (seconds, regular) = disk.files.get(path)?;
                    regular.then(|| time(*seconds))
                })),
        ))
        .no_verify_in_drop();
        let watch = watch(Arc::new(observer), files);
        // The resolution of an adopted module reads the names of this folder.
        watch.state.lock().unwrap().plan.resolution(
            &BTreeSet::from([INPUT.into()]),
            &BTreeMap::from([("specs".into(), BTreeSet::new())]),
            &BTreeMap::new(),
            None,
            None,
        );
        Self { watch, disk }
    }

    /// Run a rebuild that prepares twice, writes `files` in its first preparation, and fails with
    /// `text`.
    fn fail(&self, text: &str, files: &[(&str, bool)]) {
        self.fail_naming(NAMED, text, files);
    }

    fn fail_naming(&self, named: &str, text: &str, files: &[(&str, bool)]) {
        self.watch.begin();
        self.wait(5);
        for (file, present) in files {
            self.write(file, *present);
        }
        self.wait(5);
        self.watch.begin();
        self.wait(5);
        let failure = BuildDiagnostic {
            code: "build-invalid".into(),
            text: text.into(),
        };
        self.watch.failed(Some(&lookups(named, false)), &[failure]);
        self.wait(1);
    }

    fn write(&self, file: &str, present: bool) {
        self.change(file, Kind::File, present);
    }

    fn change(&self, file: &str, kind: Kind, present: bool) {
        let mut disk = self.disk.lock().unwrap();
        let path = Path::new("/repo").join(file);
        let now = disk.now;
        let regular = present && kind == Kind::File;
        disk.files.insert(path.clone(), (now, regular));
        disk.events.push(Event { path, kind });
    }

    /// Move `file` into its place, with a time before every rebuild.
    fn moved(&self, file: &str) {
        self.write(file, true);
        let mut disk = self.disk.lock().unwrap();
        disk.files
            .get_mut(&Path::new("/repo").join(file))
            .unwrap()
            .0 = 0;
    }

    fn wait(&self, seconds: u64) {
        self.disk.lock().unwrap().now += seconds;
    }

    /// Whether the changes since the last call start a rebuild.
    async fn starts(&self) -> bool {
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        self.watch.drain(&mut batch, reporter).await;
        batch.action.is_some()
    }
}

/// The output of a failed rebuild with an index: its path, its kind, and whether it still exists.
type Output<'a> = &'a dyn Fn(usize) -> (String, Kind, bool);

#[tokio::test]
async fn an_output_of_a_failed_rebuild_starts_one_more_rebuild_for_each_failure() {
    let kept = |path: &str, kind| (path.to_owned(), kind, true);
    let cases: [(&str, Output<'_>, usize); 7] = [
        (
            "a file that nothing names",
            &|_| kept(OUTPUT, Kind::File),
            2,
        ),
        (
            "a file that the failure names",
            &|_| kept(NAMED, Kind::File),
            2,
        ),
        (
            "a removed file",
            &|run| (format!("specs/{run}.tmp"), Kind::File, false),
            2,
        ),
        (
            "a new name in each run",
            &|run| kept(&format!("specs/{run}.txt"), Kind::File),
            3,
        ),
        (
            "a folder in a source root",
            &|_| kept("specs/gen", Kind::Directory),
            2,
        ),
        (
            "a new folder name in each run",
            &|run| kept(&format!("specs/{run}"), Kind::Directory),
            3,
        ),
        (
            "a file beside a named one",
            &|_| kept("gen/other.txt", Kind::File),
            1,
        ),
    ];
    for (case, output, expected) in cases {
        let project = Attempts::new();
        let mut runs = 0;
        loop {
            let (path, kind, present) = output(runs);
            project.watch.begin();
            project.change(&path, kind, present);
            project.fail("broken", &[]);
            runs += 1;
            if runs == 10 || !project.starts().await {
                break;
            }
        }
        assert_eq!(runs, expected, "{case}");
    }
}

#[tokio::test]
async fn a_repair_starts_a_rebuild_during_and_after_a_repeated_failure() {
    for repair in [DATA, NAMED, INPUT] {
        let project = Attempts::new();
        project.fail("broken", &[(OUTPUT, true)]);
        assert!(project.starts().await);
        project.fail("broken", &[(OUTPUT, true), (repair, true)]);
        assert!(project.starts().await, "{repair} during the rebuild");
        for _ in 0..3 {
            project.fail("broken", &[]);
            assert!(!project.starts().await);
            project.write(repair, true);
            assert!(project.starts().await, "{repair} after the rebuild");
            project.fail("broken", &[(repair, true)]);
            assert!(project.starts().await, "{repair} during the next rebuild");
        }
        project.moved(repair);
        assert!(project.starts().await, "{repair} with an older time");
    }
}

#[tokio::test]
async fn an_input_and_a_named_file_start_a_rebuild_after_the_last_new_name() {
    let project = Attempts::new();
    for output in ["specs/0.txt", "specs/1.txt"] {
        project.fail("broken", &[(output, true)]);
        assert!(project.starts().await);
    }
    project.fail("broken", &[("specs/2.txt", true), (NAMED, true)]);
    assert!(project.starts().await);
    for _ in 0..3 {
        project.fail("broken", &[(INPUT, true)]);
        assert!(project.starts().await);
    }
}

#[tokio::test]
async fn another_failure_a_manual_rebuild_and_a_save_start_the_count_again() {
    let project = Attempts::new();
    for text in ["first", "second", "third"] {
        project.fail(text, &[(OUTPUT, true)]);
        assert!(project.starts().await, "{text}");
    }
    project.fail("third", &[(OUTPUT, true)]);
    assert!(!project.starts().await);
    for save in [DATA, INPUT, DATA] {
        project.fail("third", &[(OUTPUT, true)]);
        assert!(project.starts().await);
        project.write(save, true);
        assert!(project.starts().await, "{save}");
    }
}

/// The named file, the text, and the output of a failed rebuild with an index.
type Failure = fn(usize) -> [String; 3];

#[tokio::test]
async fn failures_that_differ_each_time_stop_after_ten_and_a_save_starts_ten_more() {
    let cases: [(&str, Failure); 2] = [
        ("another text", |run| {
            [NAMED, &run.to_string(), OUTPUT].map(Into::into)
        }),
        ("another named file", |run| {
            let file = format!("gen/{run}.css");
            [file.clone(), "broken".into(), file]
        }),
    ];
    for (case, failure) in cases {
        let project = Attempts::new();
        for save in [DATA, INPUT, DATA] {
            let mut runs = 0;
            loop {
                let [named, text, output] = failure(runs);
                project.fail_naming(&named, &text, &[(&output, true)]);
                runs += 1;
                if runs == 20 || !project.starts().await {
                    break;
                }
            }
            assert_eq!(runs, 10, "{case}");
            project.write(save, true);
            assert!(project.starts().await, "{case}, {save}");
        }
    }
}
