//! A mocked view pass and assembly with settled comparison facts for screens and a page.

use std::mem;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::{
    ComparisonResult, DocumentComparison, EntryClassification, ViewKey, ViewSink,
};
use mokly_compare::move_types::{EntryPair, MovePair};
use mokly_graph::cache::Artifact;
use mokly_model::axes::EntryKind;
use mokly_model::evidence::ViewEvidence;
use mokly_model::namespace;
use mokly_model::output::artifact::File;
use mokly_model::output::validation::INDEX;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::readers;
use mokly_model::review::{
    EntryChangeReason, ReviewEntry, ReviewEntryAddress, ReviewKind, ReviewState,
};
use mokly_model::review_affected::{AffectedConsumer, ReviewSide};
use mokly_model::snapshot::MovedEntrySnapshot;

use crate::assembly::Assembler;
use crate::assembly_pass::{PassChanges, ViewOutput};
use crate::assembly_support::{assembler, config, request};
use crate::stage_spill_support::writer_for_pass;
use crate::stage_support::Writes;

use super::marker_support::{LIGHT, classified, route};
use super::marker_views::View;
use super::no_files_generation::{CLOCK, DESKTOP, Documents, MOBILE, PAGE, SCREEN, generation};
use super::support::{comparison, pair};

pub(super) const BEFORE_HOME: &str = "<iframe src='../guide/index.html'></iframe>";
pub(super) const BEFORE_GUIDE: &str = "<p>Old guide</p>";
/// The current path of the page in the declared move case.
pub(super) const MOVED_PAGE: &str = "handbook";
const BASE: [View; 5] = [
    (SCREEN, MOBILE, "<p>Mobile home</p>"),
    (SCREEN, DESKTOP, BEFORE_HOME),
    (
        CLOCK,
        MOBILE,
        r#"<!--mokly-ignore:start id="clock"-->12:00<!--mokly-ignore:end id="clock"-->"#,
    ),
    (CLOCK, DESKTOP, "<p>Desktop clock</p>"),
    (PAGE, None, BEFORE_GUIDE),
];

/// The independent reasons the fixture can give the writer to keep a generation.
pub(super) enum Case {
    /// Only a page and an ignored region change.
    Empty,
    /// Home's Desktop view is eligible, with no workspace.
    IndexView,
    /// Home's Desktop bytes differ, but only its affected workspace is eligible.
    Affected(AffectedConsumer),
}

pub(super) struct Build {
    pub(super) index: CatalogueReadModel,
    pub(super) writes: Writes,
    pub(super) before_reads: Vec<String>,
}

pub(super) fn build(case: Case) -> Build {
    let head = BASE.map(|(path, viewport, html)| {
        let html = match (path, viewport, &case) {
            (SCREEN, DESKTOP, Case::IndexView | Case::Affected(_)) => "<p>New desktop home</p>",
            (CLOCK, MOBILE, Case::Empty) => {
                r#"<!--mokly-ignore:start id="clock"-->12:01<!--mokly-ignore:end id="clock"-->"#
            }
            (PAGE, None, _) => "<p>New guide</p>",
            _ => html,
        };
        (path, viewport, html)
    });
    let before_reads = Arc::new(Mutex::new(Vec::new()));
    let before = generation(&BASE, ReviewSide::Before, false, before_reads.clone(), None);
    let after = generation(
        &head,
        ReviewSide::After,
        matches!(&case, Case::IndexView),
        Arc::default(),
        None,
    );
    let documents = [before.documents, after.documents];
    let mut result = comparison(Arc::new(before.generation), Arc::new(after.generation));
    let [mut home, desktop, mut clock, clock_desktop, page]: [_; 5] =
        classified(&BASE, &head, &[]).try_into().unwrap();
    home.documents.extend(desktop.documents);
    clock.documents.extend(clock_desktop.documents);
    let mut entries = vec![home, clock, page];
    for entry in &mut entries {
        for document in &mut entry.documents {
            if !document.same_document {
                document.state = match (entry.path.as_str(), &case) {
                    (SCREEN, Case::Affected(_)) => ReviewState::Unchanged,
                    (CLOCK, _) => {
                        document.ignored_ids.push("clock".into());
                        ReviewState::IgnoredOnly
                    }
                    _ => ReviewState::Changed,
                };
            }
        }
        entry.state = ReviewState::aggregate(entry.documents.iter().map(|document| document.state));
        if entry.state == ReviewState::Changed {
            entry.included = true;
            entry.reasons = vec![EntryChangeReason::Material];
        }
    }
    result.snapshot.removed_entries.clear();
    result.snapshot.changed_entries = entries
        .iter()
        .filter(|entry| entry.included)
        .map(|entry| entry.path.clone())
        .collect();
    result.review.entries = entries[..2]
        .iter()
        .map(|entry| reviewed_screen(&entry.path, entry.state))
        .collect();
    if let Case::Affected(consumer) = case {
        result.review.affected.push(consumer);
    }
    result.entries = entries;
    pair(&mut result);
    assemble(result, &documents, &before_reads)
}

/// Match the engine's declared move. Put a MovePair in pairing.moves, set
/// moved: true in pairing.entries, and record the move in snapshot.moved_entries.
/// The page classification sets previous_path and included. Each plan uses its own path.
pub(super) fn build_declared_page_move() -> Build {
    let before_reads = Arc::new(Mutex::new(Vec::new()));
    let before = generation(
        &[(PAGE, None, BEFORE_GUIDE)],
        ReviewSide::Before,
        false,
        before_reads.clone(),
        None,
    );
    let after = generation(
        &[(MOVED_PAGE, None, BEFORE_GUIDE)],
        ReviewSide::After,
        false,
        Arc::default(),
        Some(PAGE),
    );
    let documents = [before.documents, after.documents];
    let mut result = comparison(Arc::new(before.generation), Arc::new(after.generation));
    result.pairing.entries = vec![EntryPair {
        before: Some(0),
        after: Some(0),
        moved: true,
    }];
    let path = MOVED_PAGE.to_owned();
    let previous_path = PAGE.to_owned();
    result.pairing.moves = vec![MovePair {
        kind: EntryKind::Page,
        path: path.clone(),
        previous_path: previous_path.clone(),
    }];
    result.entries = vec![EntryClassification {
        kind: EntryKind::Page,
        path: path.clone(),
        previous_path: Some(previous_path.clone()),
        state: ReviewState::Unchanged,
        included: true,
        reasons: vec![],
        documents: vec![DocumentComparison {
            key: ViewKey {
                viewport: None,
                color_scheme: LIGHT,
            },
            before_route: Some(route(PAGE, None)),
            after_route: Some(route(MOVED_PAGE, None)),
            state: ReviewState::Unchanged,
            ignored_ids: vec![],
            evidence: ViewEvidence {
                rules: vec![],
                resources: vec![],
            },
            same_document: false,
        }],
    }];
    result.snapshot.changed_entries = vec![path.clone()];
    result.snapshot.moved_entries = vec![MovedEntrySnapshot {
        path,
        previous_path,
    }];
    result.snapshot.removed_entries.clear();
    result.counts.changes = 1;
    result.counts.moved = 1;
    assemble(result, &documents, &before_reads)
}

/// Deliver each compared view to the view pass, as the comparison stream does, then
/// finish the stage through the assembly with the ready comparison.
fn assemble(
    result: ComparisonResult,
    [before, after]: &[Documents; 2],
    before_reads: &Mutex<Vec<String>>,
) -> Build {
    let config = config();
    let mut input = request(&config, result.after.as_ref());
    input.viewer = namespace::FONT_FACES
        .iter()
        .enumerate()
        .map(|(index, face)| File {
            path: namespace::viewer(face),
            bytes: format!("face {index}").into(),
        })
        .collect();
    let (stage, writes) = writer_for_pass();
    let views = ViewOutput::new(stage, result.after.clone(), result.before.clone()).unwrap();
    for document in result.entries.iter().flat_map(|entry| &entry.documents) {
        views
            .view(
                document.key,
                delivered(before, document.before_route.as_deref()),
                delivered(after, document.after_route.as_deref()),
            )
            .unwrap();
    }
    assembler()
        .assemble_pass(input, views, PassChanges::Ready(&result))
        .unwrap();
    let writes = mem::take(&mut *writes.lock().unwrap());
    let index = readers::index(std::str::from_utf8(writes.sorted()[INDEX]).unwrap()).unwrap();
    let before_reads = mem::take(&mut *before_reads.lock().unwrap());
    Build {
        index,
        writes,
        before_reads,
    }
}

/// The route and the document of one side of a compared view, when that side has one.
fn delivered<'a>(
    documents: &'a Documents,
    route: Option<&'a str>,
) -> Option<(&'a str, &'a Artifact)> {
    route.map(|route| (route, documents[route].as_ref()))
}

fn reviewed_screen(path: &str, state: ReviewState) -> ReviewEntry {
    let address = ReviewEntryAddress {
        path: path.into(),
        title: path.into(),
        props: None,
        supplied_slots: None,
    };
    ReviewEntry {
        kind: ReviewKind::Screen,
        path: path.into(),
        title: path.into(),
        before: Some(address.clone()),
        after: Some(address),
        previous_path: None,
        state,
        included: state == ReviewState::Changed,
        reasons: vec![],
        views: vec![],
        variants: None,
    }
}
