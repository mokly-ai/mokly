//! Small immutable catalogue and protocol response factories.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use bytes::Bytes;
use mokly_git::command::CancellationMock;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Comparison, Publication, UploadMetadata};
use mokly_model::output::upload_fields::{BaseRef, Branch, ConfigPath};
use mokly_model::output::validation::{INDEX, MANIFEST, MARKER, digest};
use mokly_model::versions::EXPORT_OWNERSHIP;
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::exchange::Client;
use crate::http::{Body, Response};
use crate::redaction::Secret;
use crate::runtime::{self, ClockMock, ReporterMock};
use crate::settings::Settings;
use crate::snapshot::{BlobSource, BlobSourceMock, Prepared};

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

pub(super) struct Fixture {
    pub(super) artifact: Artifact,
    pub(super) files: BTreeMap<String, Bytes>,
}

pub(super) fn with_files(mut files: BTreeMap<String, Bytes>, metadata: UploadMetadata) -> Fixture {
    files.insert(MANIFEST.to_owned(), metadata.bytes().unwrap().into());
    let ownership = Ownership {
        schema_version: EXPORT_OWNERSHIP,
        files: files
            .iter()
            .map(|(path, bytes)| Entry {
                path: path.clone(),
                sha256: digest(bytes),
                size: bytes.len() as u64,
            })
            .collect(),
    };
    files.insert(MARKER.to_owned(), ownership.bytes().unwrap().into());
    Fixture {
        artifact: Artifact {
            directory: PathBuf::from("/private/publish"),
            ownership,
            metadata: Some(metadata),
        },
        files,
    }
}

pub(super) fn catalogue(inventory: &BuildInventory, extra: Option<(&str, Bytes)>) -> Fixture {
    let mut files: BTreeMap<_, _> = [
        ("index.html", b"shell".as_slice()),
        ("404.html", b"shell".as_slice()),
        ("static/one.txt", b"one".as_slice()),
        ("static/same.txt", b"one".as_slice()),
        ("static/two.txt", b"two".as_slice()),
    ]
    .into_iter()
    .map(|(path, bytes)| (path.to_owned(), Bytes::from_static(bytes)))
    .collect();
    let index = match &inventory.comparison {
        Some(comparison) => {
            json!({"schemaVersion":11,"base":comparison.base_ref,"baseCommit":comparison.base_sha,"changesStatus":"ready"})
        }
        None => json!({"schemaVersion":11,"base":"origin/main","changesStatus":"unavailable"}),
    };
    files.insert(INDEX.to_owned(), serde_json::to_vec(&index).unwrap().into());
    if let Some((path, bytes)) = extra {
        files.insert(path.to_owned(), bytes);
    }
    with_files(files, publication().metadata(inventory).unwrap())
}

pub(super) fn artifact(comparison: bool) -> Fixture {
    catalogue(&inventory(comparison), None)
}

pub(super) fn artifact_with_file(path: &str, bytes: Bytes) -> Fixture {
    catalogue(&inventory(false), Some((path, bytes)))
}

pub(super) fn prepared_with_file(path: &str, bytes: Bytes) -> Prepared {
    prepare(&artifact_with_file(path, bytes))
}

pub(super) fn prepared(comparison: bool) -> Prepared {
    prepare(&artifact(comparison))
}

pub(super) fn prepare(fixture: &Fixture) -> Prepared {
    Prepared::new(fixture.artifact.clone(), source(fixture)).unwrap()
}

pub(super) fn source(fixture: &Fixture) -> Arc<dyn BlobSource> {
    let files: BTreeMap<_, _> = fixture
        .files
        .iter()
        .filter(|(path, _)| !matches!(path.as_str(), MARKER | MANIFEST))
        .map(|(path, bytes)| (path.clone(), bytes.clone()))
        .collect();
    Arc::new(Unimock::new(
        BlobSourceMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, entry| Ok(files[&entry.path].to_vec()))),
    ))
}

pub(super) fn plan_size(fixture: &Fixture) -> u64 {
    [MANIFEST, MARKER, INDEX]
        .iter()
        .map(|path| fixture.files[*path].len() as u64)
        .sum()
}

pub(super) fn settings(concurrency: u8) -> Settings {
    Settings::new(
        "https://api.example.com/plan?x=1",
        Secret::new("secret/a=="),
        concurrency,
    )
    .unwrap()
}

pub(super) fn response(status: u16) -> Response {
    Response {
        status,
        content_type: Some("application/json".to_owned()),
        retry_after: None,
        body: Body::Bytes(Bytes::new()),
    }
}

pub(super) fn plan(missing: BTreeSet<String>) -> Response {
    plan_with_encoding(missing, None)
}

pub(super) fn plan_with_encoding(missing: BTreeSet<String>, encodings: Option<Value>) -> Response {
    let mut body = json!({ "schemaVersion":1, "upload":{"id":"upload-1","expiresAt":"2026-09-26T13:00:00.000Z"},
        "missing": missing, "blobUrl":"https://api.example.com/blobs/{sha256}", "completeUrl":"https://api.example.com/complete" });
    if let Some(encodings) = encodings {
        body["blobEncodings"] = encodings;
    }
    Response {
        body: Body::Bytes(serde_json::to_vec(&body).unwrap().into()),
        ..response(200)
    }
}

pub(super) fn digest_for(prepared: &Prepared, path: &str) -> String {
    prepared
        .ownership
        .files
        .iter()
        .find(|entry| entry.path == path)
        .unwrap()
        .sha256
        .clone()
}

pub(super) fn seeded_bytes(length: usize) -> Bytes {
    let mut value = 0x1234_5678_u32;
    let mut bytes = Vec::with_capacity(length);
    while bytes.len() < length {
        value ^= value << 13;
        value ^= value >> 17;
        value ^= value << 5;
        bytes.extend_from_slice(&value.to_le_bytes());
    }
    bytes.truncate(length);
    bytes.into()
}

pub(super) fn client(http: Unimock, reporter: Arc<Unimock>, clock: Arc<Unimock>) -> Client {
    Client {
        http: Arc::new(http),
        clock,
        reporter,
    }
}

pub(super) fn missing() -> BTreeSet<String> {
    [digest(b"one"), digest(b"two"), digest(b"shell")].into()
}

pub(super) fn active() -> Unimock {
    Unimock::new((
        CancellationMock::is_cancelled
            .each_call(matching!())
            .returns(false),
        runtime::CancellationMock::cancelled
            .each_call(matching!())
            .answers(&|_| Box::pin(std::future::pending())),
    ))
}

pub(super) fn clock() -> Arc<Unimock> {
    Arc::new(Unimock::new(
        ClockMock::now
            .each_call(matching!())
            .returns(1_790_424_000_000_i64),
    ))
}

pub(super) fn reporter() -> Arc<Unimock> {
    Arc::new(Unimock::new(
        ReporterMock::progress.each_call(matching!(_)).returns(()),
    ))
}
