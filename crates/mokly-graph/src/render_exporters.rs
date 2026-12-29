//! Indexed exporter jobs share immutable records and retain only finished keys.

use std::collections::BTreeMap;
use std::sync::Mutex;

use crate::key::NodeKey;
use crate::render_closure::{Parts, Records, additional};
use crate::render_preparation::Common;
use crate::workers::{ComparisonTask, RenderWorkers};

/// One module that exports a binding and can have its own key.
pub(crate) struct Exporter<'a> {
    /// The repository-relative path of the module, which its handles and its key use.
    pub(crate) path: &'a str,
    /// The name of the module in the graph, which differs behind a symbolic link.
    pub(crate) name: &'a str,
    /// The extra closure of the key.
    pub(crate) common: Common<'a>,
}

/// The calculation of the key of one exporter.
pub(crate) struct Job<'a> {
    /// The path of the module, which names the finished key.
    pub(crate) path: &'a str,
    /// The name of the module in the graph, where its closure starts.
    pub(crate) name: &'a str,
    /// The records of the extra closure.
    pub(crate) common: &'a Parts<'a>,
}

/// Run the same exporter calculation sequentially or on the supplied workers.
pub(crate) fn build(
    graph: &BTreeMap<String, Vec<String>>,
    records: &Records<'_>,
    shared: &str,
    exporters: Vec<Job<'_>>,
    workers: Option<&dyn RenderWorkers>,
) -> BTreeMap<String, NodeKey> {
    let task = ExporterKeys {
        graph,
        records,
        shared,
        exporters,
        modules: Mutex::new(BTreeMap::new()),
    };
    let count = task.exporters.len();
    if count != 0 {
        match workers {
            Some(workers) => workers.comparison_tasks(count, &task),
            None => {
                for index in 0..count {
                    task.run(index);
                }
            }
        }
    }
    task.modules
        .into_inner()
        .unwrap_or_else(|error| error.into_inner())
}

struct ExporterKeys<'a> {
    graph: &'a BTreeMap<String, Vec<String>>,
    records: &'a Records<'a>,
    shared: &'a str,
    exporters: Vec<Job<'a>>,
    modules: Mutex<BTreeMap<String, NodeKey>>,
}

impl ComparisonTask for ExporterKeys<'_> {
    fn run(&self, index: usize) {
        let Job { path, name, common } = &self.exporters[index];
        let key = {
            let extra = self.records.parts(additional(
                self.graph,
                [(*name).to_owned()],
                &common.members,
            ));
            common.key(&extra, self.shared)
        };
        self.modules
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert((*path).to_owned(), key);
    }
}
