//! An observer whose registration batches wait while a test changes the disk.

use std::collections::{BTreeSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_watch::backend::{Attachment, DirectoryWatch, NativeEvents, NotifyFactory, WatchFactory};
use mokly_watch::error::Result;
use mokly_watch::plan::Plan;

/// One change of the disk.
pub type Step = Box<dyn FnOnce() + Send>;

/// Pauses each registration batch, and takes the next step in the pause.
pub struct PausedFactory {
    platform: NotifyFactory,
    pub late: Arc<Mutex<VecDeque<Step>>>,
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

    fn current(&self, path: &Path) -> bool {
        self.platform.current(path)
    }
}

/// A factory that takes `steps`.
pub fn paused(steps: impl IntoIterator<Item = Step>) -> Arc<PausedFactory> {
    Arc::new(PausedFactory {
        platform: NotifyFactory {
            tree: Arc::new(WorkingTree),
        },
        late: Arc::new(Mutex::new(steps.into_iter().collect())),
    })
}

/// A plan for the repository at `root`, with a PostCSS root for each path of `content`.
pub fn plan(root: &Path, content: &[&str]) -> Plan {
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
