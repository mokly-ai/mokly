//! Repeated saves during rebuilds, with the native observer on a real folder.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::config_types::{ResolvedConfig, WatchAction, WatchConfig, WatchRule};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_watch::event::{Batch, Event};
use unimock::Unimock;

use crate::serve_watch::serve_watch_coverage_tests::adoptable;
use crate::serve_watch::serve_watch_tests::{config, prepared};
use crate::serve_watch::{WatchInputs, WatchedInputs};
use crate::serve_watch_state::lock;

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

    /// Run a rebuild that makes `change`, and wait until the observer has its events.
    async fn rebuild(&mut self, change: &dyn Fn(&Path)) {
        self.watch.begin();
        change(&self.root);
        let mark = self.mark();
        let observer = self.watch.state.lock().unwrap().observer.clone();
        let mut events = Vec::new();
        let arrived = async {
            while !events
                .iter()
                .flatten()
                .any(|event: &Event| event.path == mark)
            {
                observer.changed().await;
                events.extend(observer.take());
            }
        };
        tokio::time::timeout(Duration::from_secs(15), arrived)
            .await
            .unwrap();
        observer.replay(events);
        let mut prepared = prepared("src", Unimock::new(adoptable()));
        prepared.config = self.config.clone();
        let candidate = self.watch.candidate(&prepared).unwrap();
        self.watch.clone().adopt(candidate, &prepared);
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

    /// Run rebuilds that make `change` until only a recovered watch tells of the writes there, and
    /// give the number of the last one. The observer can take a move before the change that hides
    /// it. On macOS a watch belongs to its path, so nothing needs a recovery.
    async fn recover(&mut self, change: Change) -> usize {
        for attempt in 0..100 {
            self.rebuild(&|root| change(root, attempt)).await;
            self.taken().await;
            let recovered = &lock(&self.watch.state).recovered;
            let found = !recovered.replaced.is_empty() || !recovered.early.is_empty();
            if found || cfg!(target_os = "macos") {
                return attempt;
            }
        }
        panic!("each rebuild gave the move its name");
    }

    /// Whether each of three saves of `path` during a rebuild of its own starts another one.
    async fn saves(&mut self, path: &str, written: &str) -> [bool; 3] {
        let mut started = [false; 3];
        for started in &mut started {
            self.rebuild(&|root| fs::write(root.join(path), "save").unwrap())
                .await;
            *started = self.takes(written).await;
            self.rebuild(&|_| {}).await;
            assert!(!self.takes(written).await);
        }
        started
    }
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

fn rename_link(root: &Path) {
    std::os::unix::fs::symlink("real", root.join("next")).unwrap();
    fs::rename(root.join("next"), root.join("linked")).unwrap();
}

/// The platform names each of these saves, so a plugin that makes one in each compile loops.
#[tokio::test]
async fn each_save_below_a_rule_link_during_a_rebuild_starts_one() {
    let serving = &mut Serving::new();
    let started = serving
        .saves("real/content/a.txt", "linked/content/a.txt")
        .await;
    assert_eq!(started, [true; 3]);
}

/// The limit for a recovered folder ends when a named move gives the folder its watch.
#[tokio::test]
async fn each_save_in_a_recovered_folder_starts_a_rebuild_after_a_named_move() {
    let cases: [(&str, Change, Change, &str, &str); 3] = [
        (
            "the folder moves again",
            replace_hidden,
            |root, _| replace(root, "group/x"),
            "group/x/a.txt",
            "group/x/a.txt",
        ),
        (
            "another new folder starts a scan",
            |root, attempt| {
                fs::create_dir(root.join(format!("group/{attempt}"))).unwrap();
                hide(root, &format!("group/{attempt}"));
            },
            |root, _| fs::create_dir(root.join("group/other")).unwrap(),
            "group/{attempt}/a.txt",
            "group/{attempt}/a.txt",
        ),
        (
            "the link gets its name again",
            |root, _| replace(root, "real"),
            |root, _| rename_link(root),
            "real/content/a.txt",
            "linked/content/a.txt",
        ),
    ];
    for (name, during, after, path, written) in cases {
        let serving = &mut Serving::new();
        let attempt = serving.recover(during).await;
        after(&serving.root, attempt);
        serving.taken().await;
        let [path, written] =
            [path, written].map(|path| path.replace("{attempt}", &attempt.to_string()));
        assert_eq!(serving.saves(&path, &written).await, [true; 3], "{name}");
    }
}

/// Only the new watch tells of these saves, so a plugin that makes one in each compile ends.
#[cfg(not(target_os = "macos"))]
#[tokio::test]
async fn a_save_in_a_replaced_folder_counts_once_during_rebuilds() {
    let serving = &mut Serving::new();
    serving.recover(replace_hidden).await;
    let path = "group/x/a.txt";
    assert_eq!(serving.saves(path, path).await, [true, false, false]);
}

/// Other source roots need a new observer, which watches each folder without a recovery.
#[tokio::test]
async fn a_new_observer_ends_the_limit_of_a_replaced_folder() {
    let serving = &mut Serving::new();
    serving.recover(replace_hidden).await;
    let source = serving.root.join("other");
    fs::create_dir(&source).unwrap();
    serving.config.roots[0].directory.clone_from(&source);
    serving.config.roots[0].identity = source;
    serving.rebuild(&|_| {}).await;
    serving.taken().await;
    let path = "group/x/a.txt";
    assert_eq!(serving.saves(path, path).await, [true; 3]);
}
