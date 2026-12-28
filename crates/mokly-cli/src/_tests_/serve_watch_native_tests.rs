//! Repeated saves during rebuilds, with the native observer on a real folder.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::config_types::{ResolvedConfig, WatchAction, WatchConfig, WatchRule};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::event::{Batch, Event, Source};
use unimock::Unimock;

use crate::serve_watch::serve_watch_coverage_tests::adoptable;
use crate::serve_watch::serve_watch_tests::{config, prepared};
use crate::serve_watch::{WatchInputs, WatchedInputs};

/// A change in the repository during a rebuild with this number.
type Change = fn(&Path, usize);

/// A watch of three rules in a new repository. Each rebuild ends well.
struct Serving {
    _folder: tempfile::TempDir,
    root: PathBuf,
    config: ResolvedConfig,
    watch: Arc<WatchedInputs>,
    marks: usize,
}

impl Serving {
    fn new() -> Self {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path().canonicalize().unwrap();
        for directory in ["src", "marks", "real/content", "group/x"] {
            fs::create_dir_all(root.join(directory)).unwrap();
        }
        std::os::unix::fs::symlink("real", root.join("linked")).unwrap();
        let mut config = config("src");
        config.repo_root.clone_from(&root);
        config.file = root.join("mokly.config.json");
        for source in &mut config.roots {
            source.directory = root.join("src");
            source.identity = root.join("src");
        }
        let paths = ["marks/**", "group/**", "linked/content/**"];
        config.input.watch = Some(WatchConfig {
            debounce_ms: None,
            rules: Some(vec![WatchRule {
                action: WatchAction::Rebuild,
                paths: paths.map(Into::into).into(),
            }]),
        });
        let watch = Arc::new(WatchedInputs::new(Arc::new(WorkingTree), &config).unwrap());
        Self {
            _folder: folder,
            root,
            config,
            watch,
            marks: 0,
        }
    }

    /// Save a file that always counts, and give its path.
    fn mark(&mut self) -> PathBuf {
        self.marks += 1;
        let mark = self.root.join(format!("marks/{}", self.marks));
        fs::write(&mark, "mark").unwrap();
        mark
    }

    /// Run a rebuild that makes `change`. Its events can come before or after the end.
    fn rebuild(&mut self, change: &dyn Fn(&Path)) {
        self.watch.begin();
        change(&self.root);
        let mut prepared = prepared("src", Unimock::new(adoptable()));
        prepared.config = self.config.clone();
        let candidate = self.watch.candidate(&prepared).unwrap();
        self.watch.clone().adopt(candidate, &prepared);
    }

    /// What the observer gives for a save of `path`.
    async fn source(&mut self, path: &Path) -> Source {
        fs::write(path, "probe").unwrap();
        let mark = self.mark();
        let observer = self.watch.state.lock().unwrap().observer.clone();
        let mut events: Vec<Event> = Vec::new();
        let arrived = async {
            while !events.iter().any(|event| event.path == mark) {
                observer.changed().await;
                events.extend(observer.take().into_iter().flatten());
            }
        };
        tokio::time::timeout(Duration::from_secs(15), arrived)
            .await
            .unwrap();
        let event = events.iter().find(|event| event.path == path);
        event.map_or(Source::Named, |event| event.source)
    }

    /// What Serve takes of all events until now.
    async fn taken(&mut self) -> Batch {
        let mark = self.mark();
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        let arrived = async {
            while !batch.events.contains_key(&mark) {
                self.watch.changed().await;
                self.watch.drain(&mut batch, reporter.clone()).await;
            }
        };
        tokio::time::timeout(Duration::from_secs(15), arrived)
            .await
            .unwrap();
        batch
    }

    /// Whether Serve takes a change of `path`.
    async fn takes(&mut self, path: &str) -> bool {
        let path = self.root.join(path);
        self.taken().await.events.contains_key(&path)
    }

    /// Run rebuilds that make `change` until only the recovery tells of the writes in `folder`, and
    /// give the number of the last one. The observer can take a move before the change that hides
    /// it. macOS can name each of these changes, so one rebuild is enough there.
    async fn recover(&mut self, change: Change, folder: &str) -> usize {
        for attempt in 0..100 {
            self.rebuild(&|root| change(root, attempt));
            self.taken().await;
            let probe = self.root.join(numbered(folder, attempt)).join("probe");
            let source = self.source(&probe).await;
            if source == Source::Recovered || cfg!(target_os = "macos") {
                return attempt;
            }
        }
        panic!("each rebuild gave the move its name");
    }

    /// Whether each of three saves of `path` during a rebuild of its own starts another one.
    async fn saves(&mut self, path: &str, written: &str) -> [bool; 3] {
        let mut started = [false; 3];
        for started in &mut started {
            self.rebuild(&|root| fs::write(root.join(path), "save").unwrap());
            *started = self.takes(written).await;
            self.rebuild(&|_| {});
            assert!(!self.takes(written).await);
        }
        started
    }
}

fn numbered(path: &str, attempt: usize) -> String {
    path.replace("{attempt}", &attempt.to_string())
}

/// Replace the folder `place`.
fn replace(root: &Path, place: &str) {
    let [prepared, old] = ["prepared", "old"].map(|name| root.join(name));
    let _ = fs::remove_dir_all(&old);
    fs::create_dir_all(prepared.join("content")).unwrap();
    fs::rename(root.join(place), &old).unwrap();
    fs::rename(&prepared, root.join(place)).unwrap();
}

/// A new mode after a move hides the move on Linux.
fn hide(root: &Path, place: &str) {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(root.join(place), fs::Permissions::from_mode(0o750)).unwrap();
}

fn replace_hidden(root: &Path, _: usize) {
    replace(root, "group/x");
    hide(root, "group/x");
}

fn create_hidden(root: &Path, attempt: usize) {
    let folder = format!("group/{attempt}");
    fs::create_dir(root.join(&folder)).unwrap();
    hide(root, &folder);
}

/// Remove the link and make it again. The platform names two files then, and no folder.
fn link(root: &Path, target: &str) {
    fs::remove_file(root.join("linked")).unwrap();
    std::os::unix::fs::symlink(target, root.join("linked")).unwrap();
}

/// The platform names each of these saves, so each one counts.
#[tokio::test]
async fn each_save_below_a_rule_link_during_a_rebuild_starts_one() {
    let nothing: Change = |_, _| {};
    let same_target: Change = |root, _| link(root, "real");
    let moved: Change = |root, _| {
        replace(root, "real");
        std::os::unix::fs::symlink("real", root.join("next")).unwrap();
        fs::rename(root.join("next"), root.join("linked")).unwrap();
    };
    for (name, change) in [
        ("nothing", nothing),
        ("the link is made again", same_target),
        ("the real folder and the link move", moved),
    ] {
        let serving = &mut Serving::new();
        serving.rebuild(&|root| change(root, 0));
        serving.taken().await;
        let started = serving.saves("real/content/a.txt", "linked/content/a.txt");
        assert_eq!(started.await, [true; 3], "{name}");
    }
}

/// The limit for a recovered folder ends when the platform names a change that gives its watch.
#[tokio::test]
async fn each_save_in_a_recovered_folder_starts_a_rebuild_after_a_named_move() {
    let new_folder: Change = |root, _| fs::create_dir(root.join("group/other")).unwrap();
    let cases: [(&str, Change, Change, &str); 3] = [
        (
            "the folder moves again",
            replace_hidden,
            |root, _| replace(root, "group/x"),
            "group/x",
        ),
        (
            "a new folder starts a scan",
            create_hidden,
            new_folder,
            "group/{attempt}",
        ),
        (
            "a folder that no scan found yet moves before the scan",
            create_hidden,
            |root, attempt| {
                let folder = format!("group/{attempt}");
                fs::rename(root.join(&folder), root.join("away")).unwrap();
                fs::create_dir(root.join(&folder)).unwrap();
                hide(root, &folder);
                fs::create_dir(root.join("group/other")).unwrap();
            },
            "group/{attempt}",
        ),
    ];
    for (name, during, after, folder) in cases {
        let serving = &mut Serving::new();
        let attempt = serving.recover(during, folder).await;
        after(&serving.root, attempt);
        serving.taken().await;
        let path = numbered(folder, attempt) + "/a.txt";
        assert_eq!(serving.saves(&path, &path).await, [true; 3], "{name}");
    }
}

/// Only the recovery tells of these saves, so a plugin that makes one in each compile ends.
#[cfg(not(target_os = "macos"))]
#[tokio::test]
async fn a_save_that_only_the_recovery_shows_counts_once_during_rebuilds() {
    for (name, change, folder) in [
        ("a replaced folder", replace_hidden as Change, "group/x"),
        ("a new folder", create_hidden, "group/{attempt}"),
    ] {
        let serving = &mut Serving::new();
        let attempt = serving.recover(change, folder).await;
        let path = numbered(folder, attempt) + "/a.txt";
        let started = serving.saves(&path, &path).await;
        assert_eq!(started, [true, false, false], "{name}");
    }
}

/// The platform names no folder when a link gets another target like this. macOS names the link.
#[cfg(not(target_os = "macos"))]
#[tokio::test]
async fn a_save_behind_a_link_with_a_new_target_counts_once_during_rebuilds() {
    let serving = &mut Serving::new();
    fs::create_dir_all(serving.root.join("next/content")).unwrap();
    serving.taken().await;
    serving.rebuild(&|root| link(root, "next"));
    serving.taken().await;
    let started = serving.saves("next/content/a.txt", "linked/content/a.txt");
    assert_eq!(started.await, [true, false, false]);
}

/// Other source roots need a new observer, which watches each folder without a recovery.
#[tokio::test]
async fn a_new_observer_ends_the_limit_of_a_replaced_folder() {
    for late in [false, true] {
        let serving = &mut Serving::new();
        serving.recover(replace_hidden, "group/x").await;
        let source = serving.root.join("other");
        fs::create_dir(&source).unwrap();
        serving.config.roots[0].directory.clone_from(&source);
        serving.config.roots[0].identity = source;
        serving.rebuild(&|root| {
            if late {
                replace_hidden(root, 0);
            }
        });
        serving.taken().await;
        let path = "group/x/a.txt";
        assert_eq!(serving.saves(path, path).await, [true; 3], "{late}");
    }
}
