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
use crate::vite_stylesheets::{RootStylesheets, Transformed};

impl RootStylesheets<'_> {
    /// Record the state of each layout file that changed during a transform of the root. When
    /// each transform that read the file also made an expected write, the root takes the state
    /// that the last write left. The read evidence would keep the state of each write, so it does
    /// not name such a file.
    pub(crate) fn record_layouts(&self, compilation: &mut Compilation) {
        let Compilation { bundle, capture } = compilation;
        let layouts = self.stylesheets.runtime.changed_layouts.as_ref();
        let writes = layouts.map(|layouts| layouts.writes()).unwrap_or_default();
        let used = self.used();
        let mut states = BTreeMap::new();
        for (path, state) in used.iter().flat_map(|result| &result.changed_layouts) {
            let last = writes.get(path).filter(|last| {
                used.iter()
                    .filter(|result| result.reads(path))
                    .all(|result| result.rewritten.get(path) == Some(&last.series))
            });
            let state = match last {
                Some(last) => {
                    capture.rewritten.insert(path.clone(), last.series);
                    bundle.read_evidence.inputs.remove(path);
                    last.end.clone()
                }
                None => state.clone(),
            };
            let file = self.stylesheets.root.join(path);
            capture.stamp.files.insert(file, state.clone());
            let other = states.insert(path, state.clone());
            capture.consistent &= other.is_none_or(|other| other == state);
        }
    }
}

impl Transformed {
    fn reads(&self, path: &str) -> bool {
        self.stylesheet.metadata.contains_key(path)
            || self.stylesheet.dependencies.contains_key(path)
    }
}

impl CachedStylesheets {
    /// Find the files that only expected writes changed. This comes before the first Vite request
    /// of the attempt, which can write the files again. A later save of a file changes its state,
    /// so the attempt keeps the state that it found.
    pub(crate) fn with_layout_writes(mut self, runtime: &Runtime) -> Self {
        if let Some(layouts) = &runtime.changed_layouts {
            self.rewritten = layouts.writes();
            let state = |path: &str| self.tree.digest(&self.root.join(path)).ok();
            self.rewritten.retain(|path, last| state(path) == last.end);
        }
        self
    }

    /// The record of `key` with the state that this attempt found in each file that its own compile
    /// writes too, when only expected writes changed the file since. `source` holds the record,
    /// and keeps the new one.
    pub(super) fn follow_writes(
        &self,
        key: &str,
        record: Arc<Record>,
        source: &Mutex<StylesheetCache>,
    ) -> Arc<Record> {
        let states: Vec<_> = record
            .rewritten
            .iter()
            .filter_map(|(name, series)| {
                let writes = self.rewritten.get(name)?;
                (writes.series == *series).then(|| (self.root.join(name), writes.end.clone()))
            })
            .filter(|(path, state)| record.stamp.files.get(path) != Some(state))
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
