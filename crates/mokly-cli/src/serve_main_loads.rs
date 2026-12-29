//! The inputs that each load of a Storybook `main.*` changes itself. Such a change starts the next
//! rebuild only while the rebuilds can still settle, and an edit always starts one.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_cli::redaction::Message;
use mokly_model::message_text::MessageText;
use mokly_sidecar::operations::Operation;
use mokly_sidecar::storybook::{MainWrites, WrittenInput};
use mokly_sidecar::workers::Diagnostics;
use mokly_source_interface::read_states::FileState;
use mokly_watch::event::{Event, Kind};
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
    /// The inputs of each load that changed one of them.
    inputs: BTreeSet<PathBuf>,
    files: BTreeMap<PathBuf, File>,
    /// A write of a load starts the next rebuild.
    follows: bool,
}

/// An input that a load changed, as the last load left it.
struct File {
    digest: Option<String>,
    state: Option<FileState>,
    /// An edit changed the file after that load, so any load can have read other content.
    edited: bool,
    /// A load of the last rebuild read or found another content than it left.
    changed: bool,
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

    /// Keep what a load left in the inputs that it changed.
    pub(super) fn record(&self, writes: &MainWrites) {
        let Ok(root) = dunce::canonicalize(&writes.source_root) else {
            return;
        };
        let mut memory = self.memory();
        let inputs = writes.inputs.iter().map(|path| root.join(path));
        memory.inputs.extend(inputs);
        for input in &writes.written {
            memory.record(root.join(&input.path), input);
        }
    }

    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&self, first: bool) {
        let mut memory = self.memory();
        if first && !std::mem::take(&mut memory.follows) {
            memory.restart();
        }
        for file in memory.files.values_mut() {
            file.changed = false;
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
        let left = |path: &Path| memory.left(path, files);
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

    /// The change at `path` starts a rebuild. An edit of an input of `main.*` can end the changes
    /// of each load, so it starts each count again.
    pub(super) fn starts(&self, path: &Path, origin: Origin) {
        let mut memory = self.memory();
        if origin == Origin::Edit {
            let files = memory.files.iter_mut();
            for (_, file) in files.filter(|(file, _)| file.starts_with(path)) {
                file.edited = true;
            }
        }
        match origin {
            Origin::Load => memory.follows = true,
            Origin::Edit if memory.inputs.iter().any(|input| input.starts_with(path)) => {
                memory.restart_all();
            }
            Origin::Edit => memory.restart(),
        }
    }

    fn memory(&self) -> MutexGuard<'_, Memory> {
        self.memory.lock().unwrap_or_else(|e| e.into_inner())
    }
}

impl Memory {
    fn record(&mut self, path: PathBuf, input: &WrittenInput) {
        let last = self.files.remove(&path);
        let other = |digest: &Option<String>| input.read.iter().any(|read| read != digest);
        // A person changed the file after the last load, and this load wrote over the change
        // before Serve took it.
        let edited = last.as_ref().is_some_and(|last| other(&last.digest));
        if edited {
            self.restart_all();
        }
        let same = |last: &File| !last.edited && last.digest == input.digest;
        let changed = other(&input.digest) || !last.as_ref().is_some_and(same);
        let (before, rebuilds) = match last {
            Some(last) if !edited => (last.changed, last.rebuilds),
            _ => (false, 0),
        };
        let file = File {
            digest: input.digest.clone(),
            state: input.state.clone().map(FileState::from),
            edited: false,
            changed: before || changed,
            rebuilds: rebuilds.saturating_add(u32::from(changed && !before)),
        };
        self.files.insert(path, file);
    }

    /// Start each count again.
    fn restart_all(&mut self) {
        for file in self.files.values_mut() {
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
    fn left(&self, path: &Path, files: &dyn Observers) -> bool {
        self.files
            .get(path)
            .is_some_and(|file| files.holds(path, file.state.as_ref(), file.digest.as_deref()))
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
    fn main_writes(&self, writes: &MainWrites) {
        self.loads.record(writes);
    }
}

impl DiagnosticLines for ObservedLoads {
    fn line(&self, message: &Message) {
        self.inner.line(message);
    }
}

#[cfg(test)]
#[path = "_tests_/serve_main_loads_tests.rs"]
mod serve_main_loads_tests;
