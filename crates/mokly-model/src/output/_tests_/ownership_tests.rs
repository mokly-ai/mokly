//! Marker serialization size and file-count limits.

use crate::output::error::FormatError;
use crate::output::ownership::{Entry, Ownership};
use crate::versions::EXPORT_OWNERSHIP;

#[test]
fn marker_writer_has_no_publication_file_count_ceiling() {
    let output = ownership((0..60_000).map(|index| format!("file-{index:05}")));
    assert_eq!(
        Ownership::parse(&output.bytes().unwrap())
            .unwrap()
            .files
            .len(),
        60_000
    );
}

#[test]
fn marker_writer_rejects_a_marker_above_the_regular_file_limit() {
    let first_padding = "p".repeat(245);
    let segment = "p".repeat(249);
    let leaf = "p".repeat(24);
    let suffix = format!("{segment}/{segment}/{segment}/{leaf}");
    // Each distinct portable path has 1,024 ASCII bytes. Their text alone is 64 MiB.
    let output = ownership((0..65_536).map(|index| format!("{index:04x}{first_padding}/{suffix}")));
    assert!(matches!(output.bytes(), Err(FormatError::TooLarge)));
}

fn ownership(paths: impl Iterator<Item = String>) -> Ownership {
    Ownership {
        schema_version: EXPORT_OWNERSHIP,
        files: paths
            .map(|path| Entry {
                path,
                sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855".into(),
                size: 0,
            })
            .collect(),
    }
}
