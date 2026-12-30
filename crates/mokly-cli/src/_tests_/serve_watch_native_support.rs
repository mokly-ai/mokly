//! A watch with the native observer in a new repository.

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
pub(super) type Change = fn(&Path, usize);

/// A watch of three rules in a new repository. Each rebuild ends well.
pub(super) struct Serving {
    _folder: tempfile::TempDir,
    pub(super) root: PathBuf,
    pub(super) config: ResolvedConfig,
    watch: Arc<WatchedInputs>,
    marks: usize,
}

impl Serving {
    pub(super) async fn new() -> Self {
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
        let watch =
            Arc::new(WatchedInputs::new(Arc::new(WorkingTree), &config, Arc::default()).unwrap());
        let mut serving = Self {
            _folder: folder,
            root,
            config,
            watch,
            marks: 0,
        };
        // macOS can report the new root after its watch started. Serve then renews every watch, and
        // the platform drops the events that wait at that moment.
        for _ in 0..15 {
            if serving.arrived(Duration::from_secs(1)).await.is_some() {
                return serving;
            }
        }
        panic!("no save arrived");
    }

    /// Save a file that always counts, and give its path.
    fn mark(&mut self) -> PathBuf {
        self.marks += 1;
        let mark = self.root.join(format!("marks/{}", self.marks));
        fs::write(&mark, "mark").unwrap();
        mark
    }

    /// Run a rebuild that makes `change`. Its events can come before or after the end.
    pub(super) fn rebuild(&mut self, change: &dyn Fn(&Path)) {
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
    pub(super) async fn taken(&mut self) -> Batch {
        self.arrived(Duration::from_secs(15)).await.unwrap()
    }

    /// What Serve takes of all events until now, when the last one arrives within `limit`.
    async fn arrived(&mut self, limit: Duration) -> Option<Batch> {
        let mark = self.mark();
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        let arrived = async {
            while !batch.events.contains_key(&mark) {
                self.watch.changed().await;
                self.watch.drain(&mut batch, reporter.clone()).await;
            }
        };
        tokio::time::timeout(limit, arrived).await.ok()?;
        Some(batch)
    }

    /// Whether Serve takes a change of `path`.
    async fn takes(&mut self, path: &str) -> bool {
        let path = self.root.join(path);
        self.taken().await.events.contains_key(&path)
    }

    /// Run rebuilds that make `change` until only the recovery tells of the writes in `folder`, and
    /// give the number of the last one. The observer can take a move before the change that hides
    /// it. macOS can name each of these changes, so one rebuild is enough there.
    pub(super) async fn recover(&mut self, change: Change, folder: &str) -> usize {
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
    pub(super) async fn saves(&mut self, path: &str, written: &str) -> [bool; 3] {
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

pub(super) fn numbered(path: &str, attempt: usize) -> String {
    path.replace("{attempt}", &attempt.to_string())
}
