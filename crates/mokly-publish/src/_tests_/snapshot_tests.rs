//! Finalized byte snapshots, required artifacts and Plan archive structure.

use std::io::Read;
use std::sync::Arc;

use flate2::read::GzDecoder;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::inventory::Inventory;
use mokly_model::output::validation::{
    FILE_COUNT_LIMIT, FILE_LIMIT, INDEX, MANIFEST, MARKER, digest,
};
use unimock::Unimock;

use crate::error::{Error, OutputResult};
use crate::snapshot::Prepared;
use crate::snapshot::{Finalized, OutputSnapshot};

use super::support::{artifact, inventory, prepare, publication, source};

#[test]
fn plan_archive_has_only_exact_finalized_files_in_fixed_order() {
    for comparison in [false, true] {
        let output = artifact(comparison);
        let mut altered = output.clone();
        for file in &mut altered.files {
            file.bytes = b"obsolete in-memory bytes".as_slice().into();
        }
        let prepared = Prepared::new(altered.clone(), source(&output)).unwrap();
        let mut tar = tar::Archive::new(GzDecoder::new(prepared.archive.as_ref()));
        let archived: Vec<_> = tar
            .entries()
            .unwrap()
            .map(|entry| {
                let mut entry = entry.unwrap();
                assert!(entry.header().entry_type().is_file());
                assert_eq!(entry.header().uid().unwrap(), 0);
                assert_eq!(entry.header().mtime().unwrap(), 0);
                let name = entry.path().unwrap().to_str().unwrap().to_owned();
                let mut bytes = Vec::new();
                entry.read_to_end(&mut bytes).unwrap();
                (name, bytes)
            })
            .collect();
        assert_eq!(archived.len(), 3);
        assert_eq!(archived[0].0, MANIFEST);
        assert_eq!(archived[1].0, MARKER);
        assert_eq!(archived[2].0, INDEX);
        for (path, bytes) in archived {
            assert_eq!(
                bytes,
                output
                    .files
                    .iter()
                    .find(|file| file.path == path)
                    .unwrap()
                    .bytes
            );
        }
        assert_eq!(prepared.archive, prepare(&output).archive);
        let finalized = Finalized::new(altered, source(&output)).unwrap();
        let captured = finalized.capture().unwrap();
        assert_eq!(captured.prepared().directory, output.directory);
        assert_eq!(captured.prepared().ownership.files, output.ownership.files);
        assert!(std::ptr::eq(finalized.prepared(), captured.prepared()));
    }
}

#[test]
fn finalization_timestamp_changes_the_marker_and_keeps_content_digests() {
    let mut first = inventory(false);
    let mut files = Inventory::default();
    for file in artifact(false).files {
        if file.path != MANIFEST && file.path != MARKER {
            files.insert(file.path, file.bytes).unwrap();
        }
    }
    let before = Artifact::finalize(
        "/private/build".into(),
        files.clone(),
        Some(publication().metadata(&first).unwrap()),
    )
    .unwrap();
    first.exported_at = "2026-09-26T12:01:00.000Z".to_owned();
    let after = Artifact::finalize(
        "/private/build".into(),
        files,
        Some(publication().metadata(&first).unwrap()),
    )
    .unwrap();
    assert_ne!(
        before
            .files
            .iter()
            .find(|file| file.path == MARKER)
            .unwrap()
            .bytes,
        after
            .files
            .iter()
            .find(|file| file.path == MARKER)
            .unwrap()
            .bytes
    );
    assert_eq!(digest(b"shell"), prepare(&before).ownership.files[0].sha256);
}

#[test]
fn file_count_and_regular_file_limits_fail_before_upload_preparation() {
    let mut output = artifact(false);
    output.ownership.files = vec![output.ownership.files[0].clone(); FILE_COUNT_LIMIT];
    let unused_source = Arc::new(Unimock::new(()));
    assert!(matches!(
        Prepared::new(output, unused_source.clone()),
        Err(Error::TooLarge)
    ));
    let mut output = artifact(false);
    output.ownership.files[0].size = FILE_LIMIT as u64 + 1;
    assert!(matches!(
        Prepared::new(output, unused_source),
        Err(Error::TooLarge)
    ));
    assert!(matches!(
        mokly_model::output::ownership::Ownership::parse(&vec![b' '; 64 * 1024 * 1024 + 1])
            .upload(),
        Err(Error::TooLarge)
    ));
}

#[test]
fn upload_preparation_accepts_sixty_thousand_files_including_the_marker() {
    let mut files = Inventory::default();
    for (path, bytes) in [
        ("index.html", b"shell".as_slice()),
        ("404.html", b"shell"),
        (INDEX, b"{}"),
    ] {
        files.insert(path.into(), bytes.into()).unwrap();
    }
    for index in 0..59_995 {
        files
            .insert(format!("file-{index:05}"), Vec::new().into())
            .unwrap();
    }
    let output = Artifact::finalize(
        "/private/build".into(),
        files,
        Some(publication().metadata(&inventory(false)).unwrap()),
    )
    .unwrap();
    assert_eq!(output.files.len(), 60_000);
    let source = source(&output);
    let prepared = Prepared::new(output, source);
    assert!(
        matches!(prepared, Ok(ref upload) if upload.ownership.files.len() == 59_999),
        "{:?}",
        prepared.err()
    );
}
