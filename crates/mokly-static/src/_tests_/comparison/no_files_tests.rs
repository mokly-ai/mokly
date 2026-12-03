//! Assemble a ready comparison with an unread before side or one eligible view.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::material::digest;
use mokly_model::output::validation::{INDEX, MARKER};
use mokly_model::public_index::True;
use mokly_model::public_metadata::{
    CatalogueChanges, ChangeKind, ChangesStatus, ComparisonSelection,
};
use mokly_model::review_affected::ReviewSide;
use mokly_model::{namespace, readers, routes};

use crate::comparison_files::generated_snapshot_path;

use super::marker_support::{LIGHT, rendered_bytes, route};
use super::no_files_support::{
    BEFORE_GUIDE, BEFORE_HOME, DESKTOP, MOBILE, PAGE, PUBLIC_BYTES, PUBLIC_FILE, SCREEN, STYLE,
    build,
};

#[test]
fn ready_build_writes_no_comparison_files_when_no_row_compares() {
    let build = build(false);
    let files = build.writes.sorted();
    let expected = BTreeSet::from([
        "index.html".to_owned(),
        "404.html".to_owned(),
        MARKER.to_owned(),
        INDEX.to_owned(),
        namespace::viewer("deployment.json"),
        family_file(SCREEN),
        family_file(PAGE),
        namespace::generated(&route(SCREEN, DESKTOP)),
        namespace::generated(&route(SCREEN, MOBILE)),
        namespace::generated(&route(PAGE, None)),
        shell_file(SCREEN),
        shell_file(PAGE),
        namespace::viewer(namespace::FONT_FACES[0]),
        namespace::viewer(namespace::FONT_FACES[1]),
    ]);
    assert_eq!(
        files.keys().copied().collect::<BTreeSet<_>>(),
        expected.iter().map(String::as_str).collect::<BTreeSet<_>>()
    );
    assert_eq!(build.index.changes_status, ChangesStatus::Ready);
    assert_eq!(
        build.index.comparison_url.0.as_deref(),
        Some(routes::comparison_generation(&digest(b"[]\n")).as_str())
    );
    assert!(build.index.removed_entries.is_empty());
    assert!(matches!(
        build.index.pages[0].entry.changes,
        CatalogueChanges::Ready {
            kind: ChangeKind::Changed,
            included: true
        }
    ));
    let detail = readers::detail(std::str::from_utf8(files[family_file(SCREEN).as_str()]).unwrap())
        .unwrap()
        .remove(0);
    assert_eq!(
        detail
            .views
            .iter()
            .map(|view| view.same_document.as_ref())
            .collect::<Vec<_>>(),
        [Some(&True), Some(&True)]
    );
    assert!(!detail.workspace.unwrap().comparison_eligible);
    assert_eq!(build.before_reads, Vec::<String>::new());
}

#[test]
fn an_eligible_index_view_keeps_the_before_generation_without_workspace_usage() {
    let build = build(true);
    let files = build.writes.sorted();
    let detail = readers::detail(std::str::from_utf8(files[family_file(SCREEN).as_str()]).unwrap())
        .unwrap()
        .remove(0);
    assert_eq!(detail.workspace, None);
    assert!(matches!(
        build.index.screens[0].fields().visual.views[1].comparison,
        ComparisonSelection::Ready { eligible: true, .. }
    ));
    let root = build.index.comparison_url.0.unwrap();
    let expected = BTreeMap::from([
        (
            generated_snapshot_path(&route(SCREEN, DESKTOP)),
            rendered_bytes(BEFORE_HOME),
        ),
        (
            generated_snapshot_path(&route(PAGE, None)),
            rendered_bytes(BEFORE_GUIDE),
        ),
        (generated_snapshot_path("theme.css"), STYLE.to_vec()),
        (
            routes::comparison_snapshot(ReviewSide::Before, PUBLIC_FILE),
            PUBLIC_BYTES.to_vec(),
        ),
        (
            namespace::snapshot_viewer(namespace::FONT_FACES[0]),
            b"face 0".to_vec(),
        ),
        (
            namespace::snapshot_viewer(namespace::FONT_FACES[1]),
            b"face 1".to_vec(),
        ),
    ]);
    let actual: BTreeMap<_, _> = files
        .into_iter()
        .filter_map(|(path, bytes)| Some((path.strip_prefix(&root)?.to_owned(), bytes.to_vec())))
        .collect();
    assert_eq!(actual, expected);
}

fn family_file(path: &str) -> String {
    namespace::viewer(&format!("entries/{path}.json"))
}

fn shell_file(path: &str) -> String {
    format!("view/{}", routes::document(path, LIGHT))
}
