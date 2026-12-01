//! Immutable generation inventory, historical details, and cancellation.

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_index;
use mokly_model::canonical;
use mokly_model::material::digest;
use mokly_model::output::artifact::File;
use mokly_model::projection;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::readers;
use mokly_model::review::EntryChangeReason;
use mokly_model::routes;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_output;
use crate::error::Error;
use crate::stage_support::{active, writer};
use crate::transaction::CancellationMock;

use super::support::result;

/// Append one generation with a removed page and return the index and its files.
fn small_generation() -> (CatalogueReadModel, Vec<File>) {
    append_generation(result())
}

fn append_generation(result: ComparisonResult) -> (CatalogueReadModel, Vec<File>) {
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
    let (mut stage, writes) = writer(active());
    comparison_output::append(
        &result,
        &mut index,
        &mut stage,
        b"shell",
        "mokly.config.json",
        &[],
    )
    .unwrap();
    let mut writes = writes.lock().unwrap();
    let root = index
        .comparison_url
        .0
        .as_deref()
        .unwrap()
        .trim_end_matches('/');
    assert_eq!(
        writes.moves,
        [(
            routes::comparison_generation(".pending")
                .trim_end_matches('/')
                .to_owned(),
            root.to_owned()
        )]
    );
    assert_eq!(stage.entries().len(), writes.files.len());
    for file in &writes.files {
        let entry = stage
            .entries()
            .iter()
            .find(|entry| entry.path == file.path)
            .unwrap();
        assert_eq!(entry.sha256, digest(&file.bytes));
        assert_eq!(entry.size, file.bytes.len() as u64);
    }
    writes.files.sort_by(|a, b| a.path.cmp(&b.path));
    (index, std::mem::take(&mut writes.files))
}

#[test]
fn removed_detail_keeps_id_and_bytes_when_generation_context_changes() {
    let (first_index, first_files) = append_generation(result());
    let mut changed = result();
    changed.snapshot.base_commit = "c".repeat(40);
    let (second_index, second_files) = append_generation(changed);
    assert_ne!(first_index.comparison_url, second_index.comparison_url);
    let first = first_files
        .iter()
        .find(|file| file.path.ends_with("/entries/old.json"))
        .unwrap();
    let second = second_files
        .iter()
        .find(|file| file.path.ends_with("/entries/old.json"))
        .unwrap();
    assert_eq!(first.bytes, second.bytes);
    let first_detail = readers::detail(std::str::from_utf8(&first.bytes).unwrap())
        .unwrap()
        .remove(0);
    let second_detail = readers::detail(std::str::from_utf8(&second.bytes).unwrap())
        .unwrap()
        .remove(0);
    assert_eq!(first_detail.detail_id, second_detail.detail_id);
    assert_eq!(
        first_detail.detail_id,
        canonical::detail_id(&serde_json::from_slice::<serde_json::Value>(&first.bytes).unwrap())
            .unwrap()
    );
}

#[test]
fn a_small_generation_has_stable_files_and_no_public_private_snapshot() {
    let (index, files) = small_generation();
    assert_eq!(index.removed_entries.len(), 1);
    let root = index.comparison_url.0.as_ref().unwrap();
    assert!(root.starts_with("mokly-viewer/diffs/generations/") && root.ends_with('/'));
    assert!(
        files
            .iter()
            .filter(|file| file.path.starts_with("mokly-viewer/diffs/"))
            .all(|file| file.path.starts_with(root.as_str()))
    );
    let historical = files
        .iter()
        .find(|file| file.path.ends_with("/entries/old.json"))
        .unwrap();
    let detail = readers::detail(std::str::from_utf8(&historical.bytes).unwrap())
        .unwrap()
        .remove(0);
    assert_eq!(detail.reasons, Some(vec![EntryChangeReason::Removed]));
    assert!(
        !files
            .iter()
            .any(|file| file.path.ends_with("/snapshot.json"))
    );
    let snapshot = files
        .iter()
        .map(|file| format!("{} {}", file.path, digest(&file.bytes)))
        .collect::<Vec<_>>()
        .join("\n");
    let expected = include_str!("snapshots/mokly_static__comparison_tests__output_tests__a_small_generation_has_stable_files_and_no_public_private_snapshot.snap")
        .rsplit_once("\n---\n").unwrap().1
        .replace("8b8c29023024a0c5520051eab6800cfea570c66dac0fcc61dfb5d807667aa54b", "6aad793d57405364259ef8cb2f5d45207d7ac76a6255367107c937af08c05511")
        .replace("7eb1c0f7acf4d80212b9980ba2ca22ca41c988904c9facb4b9e7c7e843773e89", "4bbeb3299a4fa40b6828ed0cdc863b15422ea8e7a6670e70a1b0382b2bdb94b6");
    assert_eq!(snapshot, expected.trim_end());
}

/// Append one generation to an output that already delivers the two viewer faces.
fn generation_with_faces(sans: &'static str, mono: &'static str) -> (String, Vec<File>) {
    let result = result();
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
    let (mut output, writes) = writer(active());
    let viewer = [
        ("mokly-viewer/fonts/Geist-Variable.woff2", sans),
        ("mokly-viewer/fonts/GeistMono-Variable.woff2", mono),
    ]
    .map(|(path, bytes)| File {
        path: path.into(),
        bytes: bytes.into(),
    });
    comparison_output::append(
        &result,
        &mut index,
        &mut output,
        b"shell",
        "mokly.config.json",
        &viewer,
    )
    .unwrap();
    let files = std::mem::take(&mut writes.lock().unwrap().files);
    (index.comparison_url.0.unwrap(), files)
}

#[test]
fn a_generation_holds_each_delivered_viewer_face_with_its_exact_bytes() {
    let (root, output) = generation_with_faces("sans bytes", "mono bytes");
    let bytes = |path: String| {
        output
            .iter()
            .find(|file| file.path == path)
            .map(|file| file.bytes.clone())
    };
    assert_eq!(
        bytes(format!(
            "{root}snapshots/mokly-viewer/fonts/Geist-Variable.woff2"
        )),
        Some("sans bytes".into())
    );
    assert_eq!(
        bytes(format!(
            "{root}snapshots/mokly-viewer/fonts/GeistMono-Variable.woff2"
        )),
        Some("mono bytes".into())
    );
    let (other, _) = generation_with_faces("sans bytes", "other mono bytes");
    assert_ne!(root, other);
}

#[test]
fn the_generation_holds_no_review_file_and_its_removed_detail_is_compact() {
    let (_, files) = small_generation();
    assert!(!files.iter().any(|file| file.path.ends_with("/review.json")));
    let text = |suffix: &str| {
        let file = files
            .iter()
            .find(|file| file.path.ends_with(suffix))
            .unwrap();
        String::from_utf8(file.bytes.to_vec()).unwrap()
    };
    let detail = text("/entries/old.json");
    assert!(
        detail.starts_with("{\"") && detail.ends_with("}\n"),
        "{detail}"
    );
    assert_eq!(detail.matches('\n').count(), 1, "{detail}");
    readers::detail(&detail).unwrap();
    let file: mokly_model::public_detail_file::EntryDetailV5 =
        serde_json::from_str(&detail).unwrap();
    assert_eq!(detail, canonical::to_string(&file).unwrap());
}

#[test]
fn cancellation_after_both_sides_stops_before_removed_records_are_published() {
    let result = result();
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
    let cancellation = Unimock::new((
        CancellationMock::requested
            .next_call(matching!())
            .returns(false)
            .n_times(4),
        CancellationMock::requested
            .next_call(matching!())
            .returns(true),
    ));
    let (mut stage, writes) = writer(cancellation);
    assert!(matches!(
        comparison_output::append(
            &result,
            &mut index,
            &mut stage,
            b"shell",
            "mokly.config.json",
            &[]
        ),
        Err(Error::Cancelled)
    ));
    assert!(stage.entries().is_empty());
    let writes = writes.lock().unwrap();
    assert_eq!(writes.files.len(), 2);
    assert!(writes.moves.is_empty());
    assert!(index.removed_entries.is_empty());
    assert!(index.comparison_url.0.is_none());
}
