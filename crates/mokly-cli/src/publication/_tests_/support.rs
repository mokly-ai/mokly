//! Frozen model output used by CLI adapter tests.

use std::path::PathBuf;
use std::sync::Arc;

use mokly_git::command::CancellationMock;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::inventory::Inventory;
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Comparison, Publication};
use mokly_model::output::validation::INDEX;
use mokly_publish::redaction::Secret;
use mokly_publish::settings::Settings;
use mokly_publish::snapshot::{BlobSourceMock, Finalized};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

pub(super) fn publication() -> Publication {
    Publication {
        mokly_version: "0.14.0-beta.1+test".to_owned(),
        repository: Repository::parse("example.com/group/project").unwrap(),
        branch: "feature".to_owned(),
        head_sha: "a".repeat(40),
        pull_request: None,
    }
}

pub(super) fn inventory(comparison: bool) -> BuildInventory {
    BuildInventory {
        config_path: "tools/mokly.config.json".to_owned(),
        exported_at: "2026-09-26T12:00:00.000Z".to_owned(),
        comparison: comparison.then(|| Comparison {
            base_ref: "origin/main".to_owned(),
            base_sha: "b".repeat(40),
        }),
    }
}

pub(super) fn finalized(comparison: bool) -> Finalized {
    let inventory = inventory(comparison);
    let mut files = Inventory::default();
    for (path, bytes) in [
        ("index.html", b"shell".as_slice()),
        ("404.html", b"shell".as_slice()),
        ("static/one.txt", b"one".as_slice()),
        ("static/same.txt", b"one".as_slice()),
        ("static/two.txt", b"two".as_slice()),
    ] {
        files.insert(path.into(), bytes.into()).unwrap();
    }
    let index = match &inventory.comparison {
        Some(comparison) => {
            json!({"schemaVersion":9,"base":comparison.base_ref,"baseCommit":comparison.base_sha})
        }
        None => json!({"schemaVersion":9}),
    };
    let index = serde_json::to_vec(&index).unwrap();
    files.insert(INDEX.into(), index.clone().into()).unwrap();
    let artifact = Artifact::finalize(
        PathBuf::from("/private/publish/site"),
        files,
        Some(publication().metadata(&inventory).unwrap()),
    )
    .unwrap();
    let source = Arc::new(Unimock::new(
        BlobSourceMock::read
            .some_call(matching!((entry) if entry.path == INDEX))
            .returns(Ok(index)),
    ));
    Finalized::new(artifact, source).unwrap()
}

pub(super) fn settings(concurrency: u8) -> Settings {
    Settings::new(
        "https://api.example.com/plan?x=1",
        Secret::new("secret/a=="),
        concurrency,
    )
    .unwrap()
}

pub(super) fn active() -> Unimock {
    Unimock::new(
        CancellationMock::is_cancelled
            .each_call(matching!())
            .returns(false),
    )
}
