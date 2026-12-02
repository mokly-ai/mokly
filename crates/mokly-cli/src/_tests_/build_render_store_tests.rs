//! Static builds install equal bytes on a disk hit and after repairing a damaged entry.

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_cli::cancellation::BuildCancellation;
use mokly_cli::grammar::{Build, Common};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_compare::bundle_cache_types::{data_path, entries_path};
use mokly_compare::cache_types::Kind;
use mokly_compare::locations::{Locations, SystemLocations};
use mokly_model::output::validation::MARKER;
use serde_json::Value;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use crate::one_shot::{Lines, command_output};
use crate::render_runtime;
use crate::render_store_runtime;
use crate::static_runtime::{Context, run};
use crate::terminal::TerminalMock;

use super::serve_trace_tests::capture_cache;

struct Fixture {
    repository: TempDir,
    cache: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        let repository = tempfile::tempdir().unwrap();
        let root = repository.path();
        fs::create_dir(root.join("specs")).unwrap();
        fs::write(root.join("mokly.config.json"), "{}").unwrap();
        fs::write(
            root.join("specs/home.page.html"),
            "---\ntitle: Home\n---\n<!doctype html><html><head></head><body><p>Home</p></body></html>",
        )
        .unwrap();
        let cache = SystemLocations.repository(root).unwrap();
        Self { repository, cache }
    }

    fn build(&self) -> BuildRun {
        let warnings = Arc::new(Mutex::new(Vec::new()));
        let captured = warnings.clone();
        let terminal = Arc::new(
            Unimock::new((
                TerminalMock::stdout.each_call(matching!(_)).returns(()),
                TerminalMock::stderr
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, text| {
                        captured.lock().unwrap().push(text.to_owned());
                    }))
                    .at_least_times(0),
            ))
            .no_verify_in_drop(),
        );
        let style = Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        };
        let redactor = Arc::new(Redactor::default());
        let (progress, terminal) = command_output(&style, true, terminal);
        let phases = Arc::new(Lines::new(
            style.clone(),
            redactor.clone(),
            terminal,
            self.repository.path().to_owned(),
            progress,
        ));
        let cache = render_runtime::cache();
        let context = Context {
            style,
            redactor,
            cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
            pool: Arc::new(Mutex::new(None)),
            phases,
            cache: cache.clone(),
            documents: Arc::default(),
        };
        let options = Build {
            common: Common {
                sidecars: Some(1),
                debug_timings: true,
                ..Common::default()
            },
            out: None,
            strict: true,
            no_changes: true,
        };
        let mut output = BTreeMap::new();
        let timings = capture_cache(cache, || {
            let result = run(self.repository.path(), &options, &context, None);
            render_store_runtime::finish(
                &context.documents,
                result.is_ok(),
                context.cancellation.as_ref(),
            );
            let (artifact, _) = result.unwrap();
            for path in artifact
                .ownership
                .files
                .into_iter()
                .map(|entry| entry.path)
                .chain([MARKER.into()])
            {
                output.insert(
                    path.clone(),
                    fs::read(artifact.directory.join(path)).unwrap(),
                );
            }
        });
        let warnings = warnings.lock().unwrap().clone();
        BuildRun {
            output,
            timings,
            warnings,
        }
    }

    fn damage_entry(&self) {
        let entries = entries_path(&Kind::Renders.namespace(&self.cache));
        let segments: Vec<_> = entries
            .read_dir()
            .into_iter()
            .flatten()
            .map(|entry| entry.unwrap().path())
            .collect();
        assert_eq!(segments.len(), 1, "the first build must write its document");
        fs::write(data_path(&segments[0]), b"damaged").unwrap();
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.cache);
    }
}

struct BuildRun {
    output: BTreeMap<String, Vec<u8>>,
    timings: Vec<Value>,
    warnings: Vec<String>,
}

impl BuildRun {
    fn store_count(&self, field: &str) -> u64 {
        self.timings
            .iter()
            .filter(|record| record["stage"] == "render.store" && record["event"] == "state")
            .max_by_key(|record| record["sequence"].as_u64())
            .and_then(|record| record[field].as_u64())
            .unwrap_or(0)
    }
}

#[test]
fn unchanged_build_reuses_its_document_and_installs_the_same_bytes() {
    let fixture = Fixture::new();
    let cold = fixture.build();
    let warm = fixture.build();
    assert_eq!(warm.store_count("hits"), 1);
    assert_eq!(warm.store_count("misses"), 0);
    assert_eq!(warm.store_count("writes"), 0);
    assert_eq!(warm.output, cold.output);
}

#[test]
fn damaged_build_entry_warns_once_and_is_rendered_again() {
    let fixture = Fixture::new();
    let cold = fixture.build();
    fixture.damage_entry();
    let repaired = fixture.build();
    assert_eq!(
        repaired.warnings,
        ["[mokly/warning] A cached document could not be reused. Rendering it again.\n"]
    );
    assert_eq!(repaired.store_count("misses"), 1);
    assert_eq!(repaired.store_count("writes"), 1);
    assert_eq!(repaired.output, cold.output);
}
