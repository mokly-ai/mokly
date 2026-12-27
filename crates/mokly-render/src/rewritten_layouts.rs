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
        let used = self.used();
        let mut states = BTreeMap::new();
        for (path, state) in used.iter().flat_map(|result| &result.changed_layouts) {
            let last = layouts.and_then(|layouts| layouts.last_write(path));
            let last = last.filter(|(series, _)| {
                used.iter()
                    .filter(|result| result.reads(path))
                    .all(|result| result.rewritten.get(path) == Some(series))
            });
            let state = match last {
                Some((series, end)) => {
                    capture.rewritten.insert(path.clone(), series);
                    bundle.read_evidence.inputs.remove(path);
                    end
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
    /// Find the files that only expected writes changed. The attempt reads each file one time, so
    /// this comes before its first Vite request, which can write the files again.
    pub(crate) fn with_layout_writes(mut self, runtime: &Runtime) -> Self {
        if let Some(layouts) = &runtime.changed_layouts {
            let state = |path: &str| self.tree.digest(&self.root.join(path)).ok();
            self.rewritten = layouts.unchanged(state);
        }
        self
    }

    /// The record of `key` with the state that this attempt sees in each file that its own compile
    /// writes too, when only expected writes changed the file since. `source` holds the record,
    /// and keeps the new one.
    pub(super) fn follow_writes(
        &self,
        key: &str,
        record: Arc<Record>,
        source: &Mutex<StylesheetCache>,
    ) -> Arc<Record> {
        let writes = record.rewritten.iter();
        let states: Vec<_> = writes
            .filter(|(name, series)| self.rewritten.get(*name) == Some(*series))
            .map(|(name, _)| {
                let path = self.root.join(name);
                let state = self.tree.digest(&path).ok();
                (path, state)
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
