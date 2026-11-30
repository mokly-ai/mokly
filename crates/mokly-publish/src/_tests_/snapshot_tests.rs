//! Finalized byte snapshots, required artifacts and Plan archive structure.

use std::collections::BTreeMap;
use std::io::Read;
use std::sync::Arc;

use bytes::Bytes;
use flate2::read::GzDecoder;
use mokly_model::output::validation::{
    FILE_COUNT_LIMIT, FILE_LIMIT, INDEX, MANIFEST, MARKER, digest,
};
use unimock::Unimock;

use crate::error::{Error, OutputResult};
use crate::snapshot::{Finalized, OutputSnapshot, Prepared};

use super::support::{artifact, catalogue, inventory, prepare, publication, source, with_files};

fn archive_files(prepared: &Prepared) -> Vec<(String, Vec<u8>)> {
    let mut tar = tar::Archive::new(GzDecoder::new(prepared.archive.as_ref()));
    tar.entries()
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
        .collect()
}

#[test]
fn plan_archive_has_only_exact_finalized_files_in_fixed_order() {
    for comparison in [false, true] {
        let output = artifact(comparison);
        let prepared = Prepared::new(output.artifact.clone(), source(&output)).unwrap();
        let archived = archive_files(&prepared);
        assert_eq!(archived.len(), 3);
        assert_eq!(archived[0].0, MANIFEST);
        assert_eq!(archived[1].0, MARKER);
        assert_eq!(archived[2].0, INDEX);
        for (path, bytes) in archived {
            assert_eq!(bytes, output.files[&path]);
        }
        assert_eq!(prepared.archive, prepare(&output).archive);
        let finalized = Finalized::new(output.artifact.clone(), source(&output)).unwrap();
        let captured = finalized.capture().unwrap();
        assert_eq!(captured.prepared().directory, output.artifact.directory);
        assert_eq!(
            captured.prepared().ownership.files,
            output.artifact.ownership.files
        );
        assert!(std::ptr::eq(finalized.prepared(), captured.prepared()));
    }
}

#[test]
fn finalization_timestamp_changes_the_marker_and_keeps_content_digests() {
    let mut first = inventory(false);
    let before = prepare(&catalogue(&first, None));
    first.exported_at = "2026-09-26T12:01:00.000Z".to_owned();
    let after = prepare(&catalogue(&first, None));
    assert_ne!(archive_files(&before)[1].1, archive_files(&after)[1].1);
    assert_eq!(digest(b"shell"), before.ownership.files[0].sha256);
    assert_eq!(before.ownership.files[0], after.ownership.files[0]);
}

#[test]
fn file_count_and_regular_file_limits_fail_before_upload_preparation() {
    let mut output = artifact(false).artifact;
    output.ownership.files = vec![output.ownership.files[0].clone(); FILE_COUNT_LIMIT];
    let unused_source = Arc::new(Unimock::new(()));
    assert!(matches!(
        Prepared::new(output, unused_source.clone()),
        Err(Error::TooLarge)
    ));
    let mut output = artifact(false).artifact;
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
    let mut files = BTreeMap::from([
        ("index.html".to_owned(), Bytes::from_static(b"shell")),
        ("404.html".to_owned(), Bytes::from_static(b"shell")),
        (INDEX.to_owned(), Bytes::from_static(b"{}")),
    ]);
    for index in 0..59_995 {
        files.insert(format!("file-{index:05}"), Bytes::new());
    }
    let output = with_files(files, publication().metadata(&inventory(false)).unwrap());
    assert_eq!(output.artifact.ownership.files.len() + 1, 60_000);
    let source = source(&output);
    let prepared = Prepared::new(output.artifact, source);
    assert!(
        matches!(prepared, Ok(ref upload) if upload.ownership.files.len() == 59_999),
        "{:?}",
        prepared.err()
    );
}
