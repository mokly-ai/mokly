//! A stored stylesheet that writes a layout file in each compile keeps its result after another
//! request writes the file.
//!
//! Two requests of one build can each write new bytes into one file. The write of the second one
//! makes the record of the first one stale, and a new compile of the first one would do the same
//! to the second one, without end. A stylesheet that only reads the file compiles again.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use crate::runtime::Runtime;
use crate::stylesheet_cache::{CachedStylesheets, lock};
use crate::stylesheet_compiler::Compilation;
use crate::stylesheet_record::Record;
use crate::stylesheet_store::StylesheetCache;
use crate::vite_stylesheets::RootStylesheets;

impl RootStylesheets<'_> {
    /// Record the state of each layout file that changed during a transform of the root. Two
    /// transforms can each make an expected write, so both take the state that the last one left.
    /// The read evidence would keep the state of each write, so it does not name such a file.
    pub(crate) fn record_layouts(&self, compilation: &mut Compilation) {
        let Compilation { bundle, capture } = compilation;
        let layouts = self.stylesheets.runtime.changed_layouts.as_ref();
        let mut states = BTreeMap::new();
        for result in self.used().iter() {
            for (path, read) in &result.changed_layouts {
                let mut state = read.clone();
                if result.rewritten.contains(path) {
                    let last = layouts.and_then(|layouts| layouts.last_state(path, read));
                    state = last.unwrap_or(state);
                    capture.rewritten.insert(path.clone());
                    bundle.read_evidence.inputs.remove(path);
                }
                let file = self.stylesheets.root.join(path);
                capture.stamp.files.insert(file, state.clone());
                let other = states.insert(path.clone(), state.clone());
                capture.consistent &= other.is_none_or(|other| other == state);
            }
        }
    }
}

impl CachedStylesheets {
    /// Follow the expected writes of the watched side of Serve.
    pub(crate) fn with_layout_writes(mut self, runtime: &Runtime) -> Self {
        self.changed_layouts.clone_from(&runtime.changed_layouts);
        self
    }

    /// The record of `key` with the state that this attempt sees in each file that its own compile
    /// writes too, when only expected writes changed the file since. `source` holds the record,
    /// and keeps the new one.
    pub(super) fn rewritten(
        &self,
        key: &str,
        record: Arc<Record>,
        source: &Mutex<StylesheetCache>,
    ) -> Arc<Record> {
        let Some(layouts) = &self.changed_layouts else {
            return record;
        };
        let states: Vec<_> = record
            .rewritten
            .iter()
            .filter_map(|name| {
                let path = self.root.join(name);
                let state = self.tree.digest(&path).ok();
                let recorded = record.stamp.files.get(&path)?;
                let rewrote = layouts.rewrote(name, recorded, &state);
                rewrote.then_some((path, state))
            })
            .collect();
        if states.is_empty() {
            return record;
        }
        let mut current = record.as_ref().clone();
        current.bytes -= current.stamp.retained_bytes();
        current.stamp.files.extend(states);
        current.bytes += current.stamp.retained_bytes();
        let current = Arc::new(current);
        lock(source).insert(key.into(), current.clone());
        current
    }
}

#[cfg(test)]
#[path = "_tests_/rewritten_layouts_tests.rs"]
mod rewritten_layouts_tests;
