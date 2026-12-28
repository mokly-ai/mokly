//! Immutable generation inventory, historical details, and cancellation.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_index;
use mokly_model::canonical;
use mokly_model::material::digest;
use mokly_model::output::artifact::File;
use mokly_model::projection;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::{CatalogueChanges, ChangeKind};
use mokly_model::public_records::RemovedCatalogueRecord;
use mokly_model::readers;
use mokly_model::review::EntryChangeReason;
use mokly_model::routes;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_output;
use crate::comparison_pass_files::BeforeFiles;
use crate::error::{Error, Result};
use crate::stage_support::{active, writer};
use crate::stage_writer::StageWriter;
use crate::transaction::CancellationMock;

use super::support::{historical_page, result};

/// Append one generation with a removed page and return the index and its files.
fn small_generation() -> (CatalogueReadModel, Vec<File>) {
    append_generation(result())
}

fn append_generation(result: ComparisonResult) -> (CatalogueReadModel, Vec<File>) {
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
    let (mut stage, writes) = writer(active());
    write_generation(&result, &mut index, &mut stage, &[]).unwrap();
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
            .into_iter()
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
    let first_detail = readers::detail(std::str::from_utf8(&first.bytes).unwrap()).unwrap();
    let second_detail = readers::detail(std::str::from_utf8(&second.bytes).unwrap()).unwrap();
    assert_eq!(first_detail.detail_id(), second_detail.detail_id());
    assert_eq!(
        first_detail.detail_id(),
        canonical::detail_id(&serde_json::from_slice::<serde_json::Value>(&first.bytes).unwrap())
            .unwrap()
    );
}

#[test]
fn a_small_generation_has_stable_files_and_no_public_private_snapshot() {
    let (index, files) = small_generation();
    assert_eq!(index.removed_entries.len(), 1);
    let RemovedCatalogueRecord::Page(page) = &index.removed_entries[0].entry else {
        panic!("expected a removed page");
    };
    assert!(matches!(
        page.entry.changes,
        CatalogueChanges::Ready {
            kind: ChangeKind::Removed,
            ..
        }
    ));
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
    let detail = readers::detail(std::str::from_utf8(&historical.bytes).unwrap()).unwrap();
    assert_eq!(
        detail.entries().next().unwrap().reasons(),
        Some(&[EntryChangeReason::Removed][..])
    );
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
    insta::assert_snapshot!(snapshot);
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
    write_generation(&result, &mut index, &mut output, &viewer).unwrap();
    let files = std::mem::take(&mut writes.lock().unwrap().files);
    (index.comparison_url.0.unwrap(), files)
}

#[test]
fn a_generation_name_hashes_exactly_its_file_set() {
    let (root, files) = generation_with_faces("sans bytes", "mono bytes");
    let mut inventory: Vec<_> = files
        .iter()
        .filter_map(|file| Some((file.path.strip_prefix(&root)?, digest(&file.bytes))))
        .collect();
    inventory.sort_by_key(|(path, _)| *path);
    assert_eq!(
        inventory.iter().map(|(path, _)| *path).collect::<Vec<_>>(),
        [
            "entries/old.json",
            "previews/old/index.json",
            "snapshots/before/mokly-generated/old/index.html",
            "snapshots/mokly-viewer/fonts/Geist-Variable.woff2",
            "snapshots/mokly-viewer/fonts/GeistMono-Variable.woff2",
        ]
    );
    let mut preimage = serde_json::to_vec(&inventory).unwrap();
    preimage.push(b'\n');
    assert_eq!(root, routes::comparison_generation(&digest(&preimage)));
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
    let file: mokly_model::public_detail_file::EntryDetailV6 =
        serde_json::from_str(&detail).unwrap();
    assert_eq!(detail, canonical::to_string(&file).unwrap());
}

#[test]
fn cancellation_before_preview_write_leaves_generation_unpublished() {
    let result = result();
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
    let cancellation = Unimock::new((
        CancellationMock::requested
            .next_call(matching!())
            .returns(false)
            .n_times(2),
        CancellationMock::requested
            .next_call(matching!())
            .returns(true),
    ));
    let (mut stage, writes) = writer(cancellation);
    assert!(matches!(
        write_generation(&result, &mut index, &mut stage, &[]),
        Err(Error::Cancelled)
    ));
    assert!(stage.entries().is_empty());
    let writes = writes.lock().unwrap();
    assert_eq!(writes.files.len(), 1);
    assert!(writes.moves.is_empty());
    assert!(index.removed_entries.is_empty());
    assert!(index.comparison_url.0.is_none());
}

fn write_generation(
    result: &ComparisonResult,
    index: &mut CatalogueReadModel,
    stage: &mut StageWriter,
    viewer: &[File],
) -> Result<()> {
    let mut before = BeforeFiles::new(stage, result.before.clone())?;
    before.write("old/index.html", &historical_page(), false)?;
    comparison_output::Output {
        index,
        current_details: &mut BTreeMap::new(),
        stage,
        stub: b"shell",
        config_path: "mokly.config.json",
        viewer,
    }
    .append(result, before)
}
