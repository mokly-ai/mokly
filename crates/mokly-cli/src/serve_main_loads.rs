//! The inputs that each load of a Storybook `main.*` changes itself. Such a change starts the next
//! rebuild only while the rebuilds can still settle, and an edit always starts one.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_cli::redaction::Message;
use mokly_model::message_text::MessageText;
use mokly_sidecar::operations::Operation;
use mokly_sidecar::storybook::MainLoad;
use mokly_sidecar::workers::Diagnostics;
use mokly_watch::error::Result;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::plan::Plan;

use crate::diagnostic_lines::DiagnosticLines;
use crate::serve_main_records::Records;
use crate::serve_watch_files::Observers;
use crate::serve_watch_plan::Coverage;

/// The loads of `main.*` since Serve started.
#[derive(Default)]
pub(super) struct MainLoads {
    memory: Mutex<Memory>,
}

#[derive(Default)]
struct Memory {
    /// The inputs of each load.
    inputs: BTreeSet<PathBuf>,
    records: Records,
    /// A write of a load starts the next rebuild.
    follows: bool,
    /// A failure after the last edit started the next rebuild.
    retried: bool,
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

    /// Keep what a load read, and what it left in the files and folders that it changed.
    pub(super) fn record(&self, load: &MainLoad) {
        let Ok(root) = dunce::canonicalize(&load.source_root) else {
            return;
        };
        let mut memory = self.memory();
        for (input, read) in &load.inputs {
            let path = root.join(input);
            memory.records.found(&root, &path, read);
            memory.inputs.insert(path);
        }
        memory.records.left(&root, load);
    }

    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&self, first: bool, files: &dyn Observers) {
        let mut memory = self.memory();
        memory.records.begin(first, files);
        if first && !std::mem::take(&mut memory.follows) {
            memory.records.restart();
            memory.retried = false;
        }
    }

    /// The files that the preparation read in a folder that its loads made, and that differ now.
    /// The watch of such a folder starts only after the rebuild.
    pub(super) fn unwatched(&self, coverage: &Coverage<'_>) -> Vec<Result<Event>> {
        let memory = self.memory();
        let made = |path: &Path| path.ancestors().any(|path| memory.records.remade(path));
        let changed = |path: &Path| coverage.reads.is_some_and(|reads| reads.changed(path));
        let observed = coverage.observed.iter();
        let unwatched = observed.filter(|path| made(path) && changed(path));
        unwatched
            .map(|path| Ok(Event::new(path.to_path_buf(), Kind::File)))
            .collect()
    }

    /// The origin of the event of a folder that the last rebuild made and then left as it was. When
    /// that rebuild `failed`, a file that came and went there can be the reason. So the event starts
    /// one more rebuild.
    pub(super) fn retry(&self, event: &Event, failed: bool) -> Option<Origin> {
        let mut memory = self.memory();
        let starts = failed && !memory.retried && memory.records.remade(&event.path);
        memory.retried |= starts;
        starts.then_some(Origin::Load)
    }

    /// The origin of `event`, or none for a write of a load that starts no rebuild: the load found
    /// the same content, or the path changed in too many rebuilds in a row.
    pub(super) fn origin(
        &self,
        event: &Event,
        plan: &Plan,
        files: &dyn Observers,
    ) -> Option<Origin> {
        let mut memory = self.memory();
        let records = &memory.records;
        let left = |path: &Path| records.holds(path, files);
        let leads = || event.kind == Kind::Directory && plan.only_leads_to(&event.path, &left);
        let written = match records.written(&event.path, plan, files) {
            Some(written) => written,
            None if leads() => records.below(&event.path).collect(),
            None => Vec::new(),
        };
        if written.is_empty() {
            return Some(Origin::Edit);
        }
        let written: Vec<_> = written
            .into_iter()
            .map(|(path, _)| path.to_owned())
            .collect();
        memory.records.follow(&written).then_some(Origin::Load)
    }

    /// The change at `path` starts `action`. An edit of an input of `main.*`, or one that can
    /// select another `main.*`, can end the changes of each load, so it starts each count again.
    pub(super) fn starts(&self, path: &Path, action: Action, origin: Origin) {
        let mut memory = self.memory();
        if origin == Origin::Load {
            memory.follows = true;
            return;
        }
        memory.records.edited(path);
        if action == Action::Config || memory.inputs.iter().any(|input| input.starts_with(path)) {
            memory.records.restart_below(Path::new(""));
        } else {
            memory.records.restart();
        }
    }

    fn memory(&self) -> MutexGuard<'_, Memory> {
        self.memory.lock().unwrap_or_else(|e| e.into_inner())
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
#[path = "_tests_/serve_main_folders_support.rs"]
mod serve_main_folders_support;
#[cfg(test)]
#[path = "_tests_/serve_main_folders_tests.rs"]
mod serve_main_folders_tests;
#[cfg(test)]
#[path = "_tests_/serve_main_loads_tests.rs"]
mod serve_main_loads_tests;
#[cfg(test)]
#[path = "_tests_/serve_main_unwatched_tests.rs"]
mod serve_main_unwatched_tests;
