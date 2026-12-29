//! The inputs that each load of a Storybook `main.*` changes itself. Such a change starts the next
//! rebuild only while the rebuilds can still settle, and an edit always starts one.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_cli::redaction::Message;
use mokly_model::message_text::MessageText;
use mokly_sidecar::operations::Operation;
use mokly_sidecar::storybook::{MainLoad, WrittenFile};
use mokly_sidecar::workers::Diagnostics;
use mokly_source_interface::read_states::FileState;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::plan::Plan;

use crate::diagnostic_lines::DiagnosticLines;
use crate::serve_watch_files::Observers;

/// The rebuilds in a row, each started only by the writes of the one before it, after which the
/// writes to a file that changed in each one start no rebuild.
const REBUILD_LIMIT: u32 = 10;

/// The loads of `main.*` since Serve started.
#[derive(Default)]
pub(super) struct MainLoads {
    memory: Mutex<Memory>,
}

#[derive(Default)]
struct Memory {
    /// The inputs of each load.
    inputs: BTreeSet<PathBuf>,
    files: BTreeMap<PathBuf, File>,
    /// A write of a load starts the next rebuild.
    follows: bool,
}

/// A file that a load changed, as the last load left it.
struct File {
    digest: Option<String>,
    state: Option<FileState>,
    /// A load of the last preparation read or found another content than it left.
    changed: bool,
    /// `rebuilds` counts the present rebuild, which can prepare twice.
    counted: bool,
    /// The rebuilds in a row that changed it.
    rebuilds: u32,
}

/// How Serve takes a change that starts a rebuild.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Origin {
    /// A person or another program changed a file.
    Edit,
    /// A load of `main.*` left another content than it read, so the next load can differ.
    Load,
}

impl MainLoads {
    /// The loads that `inner` sees from now on, and the diagnostics that record them.
    pub(super) fn observing(
        inner: Arc<dyn DiagnosticLines>,
    ) -> (Arc<Self>, Arc<dyn DiagnosticLines>) {
        let loads = Arc::<Self>::default();
        let observed = ObservedLoads {
            inner,
            loads: loads.clone(),
        };
        (loads, Arc::new(observed))
    }

    /// Keep what a load read, and what it left in the files that it changed.
    pub(super) fn record(&self, load: &MainLoad) {
        let Ok(root) = dunce::canonicalize(&load.source_root) else {
            return;
        };
        let mut memory = self.memory();
        for (input, read) in &load.inputs {
            let path = root.join(input);
            memory.found(&root, &path, read);
            memory.inputs.insert(path);
        }
        for file in &load.written {
            let read = load.inputs.get(&file.path).map_or(&[][..], Vec::as_slice);
            memory.left(root.join(&file.path), file, read);
        }
    }

    /// A preparation begins, which is the first one of its rebuild when `first` is true. An edit
    /// that no watch reported ends the record of its file too.
    pub(super) fn begin(&self, first: bool, files: &dyn Observers) {
        let mut memory = self.memory();
        memory.files.retain(|path, file| file.holds(path, files));
        if first && !std::mem::take(&mut memory.follows) {
            memory.restart();
        }
        for file in memory.files.values_mut() {
            file.changed = false;
            file.counted &= !first;
        }
    }

    /// The origin of `event`, or none for a write of a load that starts no rebuild: the load read
    /// the same content, or the file changed in too many rebuilds in a row.
    pub(super) fn origin(
        &self,
        event: &Event,
        plan: &Plan,
        files: &dyn Observers,
    ) -> Option<Origin> {
        let memory = self.memory();
        let left = |path: &Path| memory.holds(path, files);
        let mut written = if left(&event.path) {
            memory.files.get(&event.path).into_iter().collect()
        } else {
            Vec::new()
        };
        if event.kind == Kind::Directory && plan.only_leads_to(&event.path, &left) {
            let below = memory.files.iter();
            let below = below.filter(|(path, _)| path.starts_with(&event.path));
            written.extend(below.map(|(_, file)| file));
        }
        if written.is_empty() {
            return Some(Origin::Edit);
        }
        let follows = |file: &&File| file.changed && file.rebuilds < REBUILD_LIMIT;
        written.iter().any(follows).then_some(Origin::Load)
    }

    /// The change at `path` starts `action`. An edit of an input of `main.*`, or one that can
    /// select another `main.*`, can end the changes of each load, so it starts each count again.
    pub(super) fn starts(&self, path: &Path, action: Action, origin: Origin) {
        let mut memory = self.memory();
        if origin == Origin::Load {
            memory.follows = true;
            return;
        }
        memory.files.retain(|file, _| !file.starts_with(path));
        if action == Action::Config || memory.inputs.iter().any(|input| input.starts_with(path)) {
            memory.restart_below(Path::new(""));
        } else {
            memory.restart();
        }
    }

    fn memory(&self) -> MutexGuard<'_, Memory> {
        self.memory.lock().unwrap_or_else(|e| e.into_inner())
    }
}

impl Memory {
    /// A load of `root` found `read` at `path`. Another content than the last load left is an edit
    /// that Serve did not take yet, and a load can write over it before Serve does.
    fn found(&mut self, root: &Path, path: &Path, read: &[Option<String>]) {
        let edited = |file: &File| read.iter().any(|digest| *digest != file.digest);
        if self.files.get(path).is_some_and(edited) {
            self.files.remove(path);
            self.restart_below(root);
        }
    }

    /// A load that found `read` at `path` left `file` there.
    fn left(&mut self, path: PathBuf, file: &WrittenFile, read: &[Option<String>]) {
        let last = self.files.remove(&path);
        let same = last.as_ref().is_some_and(|last| last.digest == file.digest);
        let changed = !same || read.iter().any(|digest| *digest != file.digest);
        let last = last.map(|last| (last.changed, last.counted, last.rebuilds));
        let (before, counted, rebuilds) = last.unwrap_or_default();
        let file = File {
            digest: file.digest.clone(),
            state: file.state.clone().map(FileState::from),
            changed: before || changed,
            counted: counted || changed,
            rebuilds: rebuilds.saturating_add(u32::from(changed && !counted)),
        };
        self.files.insert(path, file);
    }

    /// Start the count of each file below `folder` again.
    fn restart_below(&mut self, folder: &Path) {
        let files = self.files.iter_mut();
        for (_, file) in files.filter(|(path, _)| path.starts_with(folder)) {
            file.rebuilds = 0;
        }
    }

    /// Start each count again, apart from the files that reached the limit.
    fn restart(&mut self) {
        for file in self.files.values_mut() {
            if file.rebuilds < REBUILD_LIMIT {
                file.rebuilds = 0;
            }
        }
    }

    /// Whether `path` is still as a load left it.
    fn holds(&self, path: &Path, files: &dyn Observers) -> bool {
        self.files
            .get(path)
            .is_some_and(|file| file.holds(path, files))
    }
}

impl File {
    fn holds(&self, path: &Path, files: &dyn Observers) -> bool {
        files.holds(path, self.state.as_ref(), self.digest.as_deref())
    }
}

/// Diagnostics that also give each load of `main.*` to `loads`.
struct ObservedLoads {
    inner: Arc<dyn DiagnosticLines>,
    loads: Arc<MainLoads>,
}

impl Diagnostics for ObservedLoads {
    fn emit(&self, message: &MessageText) {
        self.inner.emit(message);
    }
    fn timing(&self, line: &str) {
        self.inner.timing(line);
    }
    fn operation(&self, operation: Operation, pid: u32) {
        self.inner.operation(operation, pid);
    }
    fn main_load(&self, load: &MainLoad) {
        self.loads.record(load);
    }
}

impl DiagnosticLines for ObservedLoads {
    fn line(&self, message: &Message) {
        self.inner.line(message);
    }
}

#[cfg(test)]
#[path = "_tests_/serve_main_edits_tests.rs"]
mod serve_main_edits_tests;
#[cfg(test)]
#[path = "_tests_/serve_main_loads_tests.rs"]
mod serve_main_loads_tests;
