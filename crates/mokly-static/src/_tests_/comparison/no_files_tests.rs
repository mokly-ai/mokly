//! Assemble ready comparisons with an unread before side or an eligible row.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::axes::Viewport;
use mokly_model::detail_read::DetailFileRead;
use mokly_model::material::digest;
use mokly_model::output::validation::{INDEX, MARKER};
use mokly_model::public_metadata::{
    CatalogueChanges, ChangeKind, ChangesStatus, ComparisonSelection,
};
use mokly_model::review::{ReviewEntryAddress, ReviewState};
use mokly_model::review_affected::{
    AffectedConsumer, AffectedConsumerAddress, AffectedInstance, AffectedUsageEvidence,
    ComponentUsageContext, ConsumerKind, ReviewSide,
};
use mokly_model::{namespace, readers, routes};

use crate::comparison_files::generated_snapshot_path;

use super::marker_support::{LIGHT, rendered_bytes, route};
use super::no_files_generation::{
    CLOCK, DESKTOP, MOBILE, PAGE, PUBLIC_BYTES, PUBLIC_FILE, SCREEN, STYLE,
};
use super::no_files_support::{
    BEFORE_GUIDE, BEFORE_HOME, Build, Case, MOVED_PAGE, build, build_declared_page_move,
};

const UNMODIFIED: ComparisonSelection = ComparisonSelection::Ready {
    kind: ChangeKind::Unmodified,
    eligible: false,
};
const CHANGED_COMPONENT: &str = "button";

#[test]
fn ready_build_writes_no_comparison_files_when_no_row_compares() {
    let build = build(Case::Empty);
    let files = build.writes.sorted();
    let expected = BTreeSet::from([
        "index.html".to_owned(),
        "404.html".to_owned(),
        MARKER.to_owned(),
        INDEX.to_owned(),
        namespace::viewer("deployment.json"),
        family_file(SCREEN),
        family_file(CLOCK),
        family_file(PAGE),
        namespace::generated(&route(SCREEN, DESKTOP)),
        namespace::generated(&route(SCREEN, MOBILE)),
        namespace::generated(&route(CLOCK, DESKTOP)),
        namespace::generated(&route(CLOCK, MOBILE)),
        namespace::generated(&route(PAGE, None)),
        shell_file(SCREEN),
        shell_file(CLOCK),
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
    let detail = screen_detail(&files, SCREEN);
    let entry = detail.entries().next().unwrap();
    assert_eq!(
        entry
            .views()
            .map(|view| view.same_document())
            .collect::<Vec<_>>(),
        [true, true]
    );
    assert!(!entry.workspace().unwrap().comparison_eligible);
    let ignored = screen_detail(&files, CLOCK);
    let mobile = ignored.entries().next().unwrap().views().next().unwrap();
    assert_eq!(mobile.viewport(), Viewport::Mobile);
    assert_eq!(mobile.state(), Some(ReviewState::IgnoredOnly));
    assert!(!mobile.same_document());
    assert_eq!(
        build
            .index
            .screens
            .iter()
            .find(|screen| screen.fields().entry.path == CLOCK)
            .unwrap()
            .fields()
            .visual
            .views[0]
            .comparison,
        UNMODIFIED
    );
    assert_eq!(build.before_reads, Vec::<String>::new());
    assert_eq!(build.writes.reads, Vec::<String>::new());

    assert_declared_page_move_leaves_generation_empty();
}

fn assert_declared_page_move_leaves_generation_empty() {
    let build = build_declared_page_move();
    assert_eq!(build.index.changes_status, ChangesStatus::Ready);
    assert_eq!(build.index.pages.len(), 1);
    let page = &build.index.pages[0].entry;
    assert_eq!(page.path, MOVED_PAGE);
    assert_eq!(page.previous_path.as_deref(), Some(PAGE));
    assert_eq!(
        page.changes,
        CatalogueChanges::Ready {
            kind: ChangeKind::Unmodified,
            included: true
        }
    );
    assert!(build.index.screens.is_empty());
    assert!(build.index.components.is_empty());
    assert!(build.index.removed_entries.is_empty());
    let prefix = routes::comparison_generations();
    let files: Vec<_> = build
        .writes
        .sorted()
        .into_keys()
        .filter(|path| path.starts_with(&prefix))
        .collect();
    assert_eq!(files, Vec::<&str>::new(), "declared page move");
    assert_eq!(
        build.before_reads,
        Vec::<String>::new(),
        "declared page move"
    );
    assert_eq!(
        build.writes.reads,
        Vec::<String>::new(),
        "declared page move"
    );
    assert_eq!(
        build.index.comparison_url.0.as_deref(),
        Some(routes::comparison_generation(&digest(b"[]\n")).as_str())
    );
}

#[test]
fn an_eligible_index_view_keeps_the_before_generation_without_workspace_usage() {
    let build = build(Case::IndexView);
    let detail = screen_detail(&build.writes.sorted(), SCREEN);
    assert_eq!(detail.entries().next().unwrap().workspace(), None);
    assert!(matches!(
        build
            .index
            .screens
            .iter()
            .find(|screen| screen.fields().entry.path == SCREEN)
            .unwrap()
            .fields()
            .visual
            .views[1]
            .comparison,
        ComparisonSelection::Ready { eligible: true, .. }
    ));
    assert_retained_generation(&build);
}

#[test]
fn an_affected_workspace_keeps_the_before_generation_without_index_eligibility() {
    let build = build(Case::Affected(affected_home()));
    assert!(build.index.removed_entries.is_empty());
    assert!(build.index.components.is_empty());
    assert_eq!(
        build
            .index
            .screens
            .iter()
            .flat_map(|screen| &screen.fields().visual.views)
            .map(|view| &view.comparison)
            .collect::<Vec<_>>(),
        [&UNMODIFIED; 4]
    );
    let detail = screen_detail(&build.writes.sorted(), SCREEN);
    let workspace = detail.entries().next().unwrap().workspace().unwrap();
    assert!(workspace.comparison_eligible);
    assert_eq!(
        workspace
            .related_components
            .iter()
            .map(|component| component.path.as_str())
            .collect::<Vec<_>>(),
        [CHANGED_COMPONENT]
    );
    assert_retained_generation(&build);
}

fn affected_home() -> AffectedConsumer {
    let kind = ConsumerKind::Screen;
    AffectedConsumer {
        changed_component_id: CHANGED_COMPONENT.into(),
        consumer: AffectedConsumerAddress {
            path: SCREEN.into(),
            kind,
        },
        evidence: vec![AffectedUsageEvidence {
            side: ReviewSide::Before,
            context: ComponentUsageContext {
                kind,
                entry: Arc::new(ReviewEntryAddress {
                    path: SCREEN.into(),
                    title: SCREEN.into(),
                    props: None,
                    supplied_slots: None,
                }),
                viewport: Viewport::Desktop,
                color_scheme: LIGHT,
            },
            via: vec![AffectedInstance {
                component_id: CHANGED_COMPONENT.into(),
                instance_key: "a".repeat(64).into(),
            }],
        }],
    }
}

fn assert_retained_generation(build: &Build) {
    let root = build.index.comparison_url.0.as_deref().unwrap();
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
    let actual: BTreeMap<_, _> = build
        .writes
        .sorted()
        .into_iter()
        .filter_map(|(path, bytes)| Some((path.strip_prefix(root)?.to_owned(), bytes.to_vec())))
        .collect();
    assert_eq!(actual, expected);
}

fn screen_detail(files: &BTreeMap<&str, &[u8]>, path: &str) -> DetailFileRead {
    readers::detail(std::str::from_utf8(files[family_file(path).as_str()]).unwrap()).unwrap()
}

fn family_file(path: &str) -> String {
    namespace::viewer(&format!("entries/{path}.json"))
}

fn shell_file(path: &str) -> String {
    format!("view/{}", routes::document(path, LIGHT))
}
