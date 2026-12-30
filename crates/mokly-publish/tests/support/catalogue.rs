//! Receiver fixture independent of source discovery or the static renderer.

use std::collections::BTreeMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use flate2::read::GzDecoder;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Comparison, Publication};
use mokly_model::output::upload_fields::{BaseRef, Branch, ConfigPath};
use mokly_model::output::validation::{INDEX, MANIFEST, MARKER, digest};
use mokly_model::versions::{CATALOGUE_INDEX, EXPORT_OWNERSHIP};
use mokly_publish::error::Result;
use mokly_publish::snapshot::{BlobSource, Prepared};
use serde_json::Value;

struct Installed(PathBuf);

impl BlobSource for Installed {
    fn read(&self, entry: &Entry) -> Result<Vec<u8>> {
        Ok(fs::read(self.0.join(&entry.path)).unwrap())
    }
}

pub fn prepare(output: &Artifact) -> Prepared {
    Prepared::new(
        output.clone(),
        Arc::new(Installed(output.directory.clone())),
    )
    .unwrap()
}

pub fn artifact(directory: PathBuf, comparison: bool, extra: &[(&str, &[u8])]) -> Artifact {
    let publication = Publication {
        mokly_version: "0.14.0".to_owned(),
        repository: Repository::parse("example.com/team/project").unwrap(),
        branch: Branch::new("feature").unwrap(),
        head_sha: "a".repeat(40),
        pull_request: Some(23),
    };
    let comparison = comparison.then(|| Comparison {
        base_ref: BaseRef::new("origin/main").unwrap(),
        base_sha: "b".repeat(40),
    });
    let index = match &comparison {
        Some(comparison) => format!(
            "{{\"schemaVersion\":{CATALOGUE_INDEX},\"base\":\"{}\",\"baseCommit\":\"{}\"}}",
            comparison.base_ref.as_str(),
            comparison.base_sha
        ),
        None => format!("{{\"schemaVersion\":{CATALOGUE_INDEX}}}"),
    };
    let metadata = publication
        .metadata(&BuildInventory {
            config_path: ConfigPath::new(
                Path::new("/repo/nested/mokly.config.json"),
                Path::new("/repo"),
            )
            .unwrap(),
            exported_at: "2026-09-26T12:00:00.000Z".to_owned(),
            comparison,
        })
        .unwrap();
    let manifest = metadata.bytes().unwrap();
    let mut files: Vec<_> = [
        ("index.html", b"shell".as_slice()),
        ("404.html", b"shell".as_slice()),
        ("static/shared.txt", b"\0\xff\x80shared".as_slice()),
        ("static/alias.txt", b"\0\xff\x80shared".as_slice()),
        (INDEX, index.as_bytes()),
        (MANIFEST, &manifest),
    ]
    .into_iter()
    .chain(extra.iter().copied())
    .map(|(path, bytes)| {
        let destination = directory.join(path);
        fs::create_dir_all(destination.parent().unwrap()).unwrap();
        fs::write(destination, bytes).unwrap();
        Entry {
            path: path.into(),
            sha256: digest(bytes),
            size: bytes.len() as u64,
        }
    })
    .collect();
    files.sort_by(|a, b| a.path.cmp(&b.path));
    let ownership = Ownership {
        schema_version: EXPORT_OWNERSHIP,
        files,
    };
    fs::write(directory.join(MARKER), ownership.bytes().unwrap()).unwrap();
    Artifact {
        directory,
        ownership,
        metadata: Some(metadata),
    }
}

pub fn validate_plan(body: &[u8], output: &Artifact) -> BTreeMap<String, Vec<u8>> {
    let mut archive = tar::Archive::new(GzDecoder::new(body));
    let mut files = BTreeMap::new();
    let mut order = Vec::new();
    for file in archive.entries().unwrap() {
        let mut file = file.unwrap();
        assert!(file.header().entry_type().is_file());
        let path = file.path().unwrap().to_str().unwrap().to_owned();
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes).unwrap();
        assert_eq!(bytes, fs::read(output.directory.join(&path)).unwrap());
        assert!(files.insert(path.clone(), bytes).is_none());
        order.push(path);
    }
    let manifest: Value = serde_json::from_slice(&files[MANIFEST]).unwrap();
    let marker: Value = serde_json::from_slice(&files[MARKER]).unwrap();
    assert_eq!(manifest["schemaVersion"], 3);
    assert_eq!(manifest.as_object().unwrap().len(), 10);
    assert_eq!(marker["schemaVersion"], 3);
    assert_eq!(order, [MANIFEST, MARKER, INDEX]);
    for entry in marker["files"].as_array().unwrap() {
        let path = entry["path"].as_str().unwrap();
        let actual = fs::read(output.directory.join(path)).unwrap();
        assert_eq!(entry["sha256"], digest(&actual));
        assert_eq!(entry["size"], actual.len());
    }
    assert_eq!(
        marker["files"].as_array().unwrap().len(),
        output.ownership.files.len()
    );
    files
}
