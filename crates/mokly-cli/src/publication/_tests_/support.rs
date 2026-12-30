//! Frozen model output used by CLI adapter tests.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_git::command::CancellationMock;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Comparison, Publication};
use mokly_model::output::upload_fields::{BaseRef, Branch, ConfigPath};
use mokly_model::output::validation::{INDEX, MANIFEST, digest};
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_publish::redaction::Secret;
use mokly_publish::settings::Settings;
use mokly_publish::snapshot::{BlobSourceMock, Prepared};
use serde_json::json;
use tokio::sync::oneshot;
use unimock::{MockFn, Unimock, matching};

use crate::publication::build::Installed;
use crate::publication::command::ResolveSettingsMock;

pub(super) fn publication() -> Publication {
    Publication {
        mokly_version: "0.14.0-beta.1+test".to_owned(),
        repository: Repository::parse("example.com/group/project").unwrap(),
        branch: Branch::new("feature").unwrap(),
        head_sha: "a".repeat(40),
        pull_request: None,
    }
}

pub(super) fn inventory(comparison: bool) -> BuildInventory {
    BuildInventory {
        config_path: ConfigPath::new(
            Path::new("/repo/tools/mokly.config.json"),
            Path::new("/repo"),
        )
        .unwrap(),
        exported_at: "2026-09-26T12:00:00.000Z".to_owned(),
        comparison: comparison.then(|| Comparison {
            base_ref: BaseRef::new("origin/main").unwrap(),
            base_sha: "b".repeat(40),
        }),
    }
}

pub(super) fn prepared(comparison: bool) -> Arc<Prepared> {
    let inventory = inventory(comparison);
    let index = match &inventory.comparison {
        Some(comparison) => {
            json!({"schemaVersion":11,"base":comparison.base_ref,"baseCommit":comparison.base_sha})
        }
        None => json!({"schemaVersion":11}),
    };
    let index = serde_json::to_vec(&index).unwrap();
    let metadata = publication().metadata(&inventory).unwrap();
    let manifest = metadata.bytes().unwrap();
    let files = [
        ("404.html", b"shell".as_slice()),
        ("index.html", b"shell".as_slice()),
        (MANIFEST, &manifest),
        (INDEX, &index),
        ("static/one.txt", b"one".as_slice()),
        ("static/same.txt", b"one".as_slice()),
        ("static/two.txt", b"two".as_slice()),
    ]
    .map(|(path, bytes)| Entry {
        path: path.into(),
        sha256: digest(bytes),
        size: bytes.len() as u64,
    });
    let artifact = Artifact {
        directory: PathBuf::from("/private/publish/site"),
        ownership: Ownership {
            schema_version: EXPORT_OWNERSHIP,
            files: files.into(),
        },
        metadata: Some(metadata),
    };
    let source = Arc::new(Unimock::new(
        BlobSourceMock::read
            .some_call(matching!((entry) if entry.path == INDEX))
            .returns(Ok(index)),
    ));
    Arc::new(Prepared::new(artifact, source).unwrap())
}

/// An installed output that no read holds open.
pub(super) fn installed(prepared: Arc<Prepared>) -> Installed {
    let (_, released) = oneshot::channel();
    Installed { prepared, released }
}

pub(super) fn settings(concurrency: u8) -> Unimock {
    let settings = Settings::new(
        "https://api.example.com/plan?x=1",
        Secret::new("secret/a=="),
        concurrency,
    )
    .unwrap();
    Unimock::new(
        ResolveSettingsMock::resolve
            .each_call(matching!(_, _, _, _))
            .answers_arc(Arc::new(move |_, _, _, _, _| Ok(settings.clone()))),
    )
}

pub(super) fn active() -> Unimock {
    Unimock::new(
        CancellationMock::is_cancelled
            .each_call(matching!())
            .returns(false),
    )
}
