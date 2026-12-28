//! Publication uses the installed file and reports changes with its path.

use std::error;
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_cli::output::{Mode, Style};
use mokly_cli::publication::source::InstalledBlobs;
use mokly_cli::publish_errors::render;
use mokly_cli::redaction::Redactor;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Publication};
use mokly_model::output::upload_fields::{Branch, ConfigPath};
use mokly_model::output::validation::{INDEX, MANIFEST, MARKER, digest};
use mokly_platform::rename::SystemRename;
use mokly_publish::completion::Outcome;
use mokly_publish::error::Error;
use mokly_publish::exchange::{Client, Exchange};
use mokly_publish::http::{Body, HttpMock, Response, Step};
use mokly_publish::redaction::Secret;
use mokly_publish::runtime::{ClockMock, CommandCancellation, SilentReporter};
use mokly_publish::settings::Settings;
use mokly_publish::snapshot::{BlobSource, Prepared};
use mokly_static::filesystem::SystemFiles;
use mokly_static::location::Boundary;
use mokly_static::transaction::{Cancellation, OutputTransactions, Transactions};
use serde_json::json;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

#[path = "installed_publication/release_tests.rs"]
mod release_tests;

const FILE: &str = "static/output.txt";
const ORIGINAL: &[u8] = b"original";

struct Active;

impl Cancellation for Active {
    fn requested(&self) -> bool {
        false
    }
}

fn install(root: &Path) -> Artifact {
    let transaction = OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    }
    .open(
        &root.join("site"),
        Boundary {
            allowed: root.into(),
            lexical_allowed: None,
            roots: vec![],
            inputs: vec![],
        },
    )
    .unwrap();
    let mut stage = transaction.open_stage(Arc::new(Active)).unwrap();
    stage.write(INDEX, b"{}").unwrap();
    stage.write(FILE, ORIGINAL).unwrap();
    let metadata = Publication {
        mokly_version: "0.14.0".into(),
        repository: Repository::parse("example.com/team/project").unwrap(),
        branch: Branch::new("feature").unwrap(),
        head_sha: "a".repeat(40),
        pull_request: None,
    }
    .metadata(&BuildInventory {
        config_path: ConfigPath::new(Path::new("/repo/mokly.config.json"), Path::new("/repo"))
            .unwrap(),
        exported_at: "2026-09-26T12:00:00.000Z".into(),
        comparison: None,
    })
    .unwrap();
    let artifact = stage.finish(Some(metadata)).unwrap();
    transaction.install(&Active).unwrap();
    artifact
}

fn response(status: u16, body: Vec<u8>) -> Response {
    Response {
        status,
        content_type: Some("application/json".into()),
        retry_after: None,
        body: Body::Bytes(body.into()),
    }
}

fn prepare(artifact: Artifact) -> Prepared {
    let (source, _) = InstalledBlobs::open(&artifact.directory).unwrap();
    Prepared::new(artifact, Arc::new(source)).unwrap()
}

fn plan() -> Response {
    response(
        200,
        serde_json::to_vec(&json!({
            "schemaVersion": 1,
            "upload": {"id": "round", "expiresAt": "2099-01-01T00:00:00.000Z"},
            "missing": [digest(ORIGINAL)],
            "blobUrl": "https://example.com/blobs/{sha256}",
            "completeUrl": "https://example.com/complete"
        }))
        .unwrap(),
    )
}

fn settings() -> Settings {
    Settings::new("https://example.com/plan", Secret::new("secret"), 1).unwrap()
}

#[tokio::test]
async fn blob_reads_installed_bytes_when_its_job_starts() {
    let directory = TempDir::new().unwrap();
    let artifact = install(directory.path());
    let path = artifact.directory.join(FILE);
    for path in [FILE, MANIFEST, MARKER] {
        fs::remove_file(artifact.directory.join(path)).unwrap();
    }
    let prepared = prepare(artifact);
    let captured = Arc::new(Mutex::new(Vec::new()));
    let observed = Arc::clone(&captured);
    let client = Client {
        http: Arc::new(Unimock::new((
            HttpMock::send
                .next_call(matching!((request, _) if request.step == Step::Plan))
                .answers_arc(Arc::new(move |_, _, _| {
                    fs::write(&path, ORIGINAL).unwrap();
                    Box::pin(async { Ok(plan()) })
                })),
            HttpMock::send
                .next_call(matching!((request, _) if request.step == Step::Blob))
                .answers_arc(Arc::new(move |_, request, _| {
                    observed.lock().unwrap().push(request.body.to_vec());
                    Box::pin(async { Ok(response(204, Vec::new())) })
                })),
            HttpMock::send
                .next_call(matching!((request, _) if request.step == Step::Complete))
                .answers(&|_, _, _| Box::pin(async { Ok(response(201, b"{}".to_vec())) })),
        ))),
        clock: Arc::new(Unimock::new(
            ClockMock::now.each_call(matching!()).returns(0_i64),
        )),
        reporter: Arc::new(SilentReporter),
    };
    let receipt = client
        .publish(&prepared, &settings(), &CommandCancellation::default())
        .await
        .unwrap();
    assert_eq!(*captured.lock().unwrap(), [ORIGINAL.to_vec()]);
    assert_eq!(receipt.completion.outcome, Outcome::Published);
}

#[derive(Debug)]
enum Change {
    Size,
    Digest,
    Missing,
    Directory,
    Symlink,
}

impl Change {
    fn apply(&self, path: &Path, target: &Path) {
        fs::remove_file(path).unwrap();
        match self {
            Self::Size => fs::write(path, b"more bytes").unwrap(),
            Self::Digest => fs::write(path, b"modified").unwrap(),
            Self::Missing => (),
            Self::Directory => fs::create_dir(path).unwrap(),
            Self::Symlink => {
                fs::write(target, ORIGINAL).unwrap();
                #[cfg(unix)]
                std::os::unix::fs::symlink(target, path).unwrap();
                #[cfg(windows)]
                std::os::windows::fs::symlink_file(target, path).unwrap();
            }
        }
    }
}

#[tokio::test]
async fn changed_installed_files_report_the_typed_path_and_invalid_bundle_code() {
    for change in [
        Change::Size,
        Change::Digest,
        Change::Missing,
        Change::Directory,
        Change::Symlink,
    ] {
        let directory = TempDir::new().unwrap();
        let artifact = install(directory.path());
        let path = artifact.directory.join(FILE);
        let prepared = prepare(artifact);
        change.apply(&path, &directory.path().join("target"));
        let client = Client {
            http: Arc::new(Unimock::new(
                HttpMock::send
                    .some_call(matching!((request, _) if request.step == Step::Plan))
                    .answers(&|_, _, _| Box::pin(async { Ok(plan()) })),
            )),
            clock: Arc::new(Unimock::new(())),
            reporter: Arc::new(SilentReporter),
        };
        let result = client
            .publish(&prepared, &settings(), &CommandCancellation::default())
            .await;
        assert!(
            matches!(&result, Err(Error::InvalidInstalledFile { path, .. }) if path == FILE),
            "{change:?}: {result:?}"
        );
        let error = result.unwrap_err();
        let cause = error::Error::source(&error);
        assert_eq!(
            cause.is_some_and(|source| source.is::<mokly_static::error::Error>()),
            matches!(
                change,
                Change::Missing | Change::Directory | Change::Symlink
            ),
            "{change:?}: {error:?}"
        );
        let output = render(
            &error,
            &Style {
                mode: Mode::Plain,
                color: false,
                ascii: false,
                columns: 200,
            },
            &Redactor::collect(&[], None),
        );
        assert_eq!(
            output,
            "[mokly/upload-invalid-bundle] Could not verify installed file static/output.txt. Rebuild the catalogue and retry.\n",
            "{change:?}"
        );
    }
}

#[test]
fn installed_file_rejects_a_directory_link() {
    let directory = TempDir::new().unwrap();
    let artifact = install(directory.path());
    let (source, _) = InstalledBlobs::open(&artifact.directory).unwrap();
    let path = artifact.directory.join(FILE);
    let assets = path.parent().unwrap();
    let relocated = directory.path().join("relocated-assets");
    replace_with_directory_link(assets, &relocated);

    let entry = artifact
        .ownership
        .files
        .iter()
        .find(|entry| entry.path == FILE)
        .unwrap();
    let result = source.read(entry);
    assert!(
        matches!(&result, Err(Error::InvalidInstalledFile { path, .. }) if path == FILE),
        "{result:?}"
    );

    for link_at_parent in [true, false] {
        let directory = TempDir::new().unwrap();
        let private = directory.path().join("private");
        fs::create_dir(&private).unwrap();
        let artifact = install(&private);
        let linked = if link_at_parent {
            artifact.directory.parent().unwrap()
        } else {
            &artifact.directory
        };
        replace_with_directory_link(linked, &directory.path().join("relocated"));
        let error = InstalledBlobs::open(&artifact.directory).err();
        assert!(
            matches!(
                &error,
                Some(Error::InvalidInstalledFile { path, source: Some(source) })
                    if path == INDEX && source.is::<mokly_static::error::Error>()
            ),
            "{linked:?}: {error:?}"
        );
    }
}

fn replace_with_directory_link(path: &Path, target: &Path) {
    fs::rename(path, target).unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, path).unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_dir(target, path).unwrap();
}
