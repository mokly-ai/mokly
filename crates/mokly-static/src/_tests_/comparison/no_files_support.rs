//! A mocked static assembly with settled comparison facts for screens and a page.

use std::mem;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::{
    ComparisonResult, DocumentComparison, EntryClassification, ViewKey,
};
use mokly_compare::move_types::{EntryPair, MovePair};
use mokly_model::axes::EntryKind;
use mokly_model::evidence::ViewEvidence;
use mokly_model::namespace;
use mokly_model::output::artifact::File;
use mokly_model::output::validation::INDEX;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::readers;
use mokly_model::review::{
    EntryChangeReason, ReviewEntry, ReviewEntryAddress, ReviewKind, ReviewState,
};
use mokly_model::review_affected::{AffectedConsumer, ReviewSide};
use mokly_model::snapshot::MovedEntrySnapshot;

use crate::assembly::Assembler;
use crate::assembly_support::{assembler, config, request};
use crate::changes::ChangeState;
use crate::stage_support::{Writes, active, writer};

use super::marker_support::{LIGHT, classified, route};
use super::marker_views::View;
use super::no_files_generation::{CLOCK, DESKTOP, MOBILE, PAGE, SCREEN, generation};
use super::support::comparison;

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

struct Ready(ComparisonResult);

impl ChangeState for Ready {
    fn status(&self) -> ChangesStatus {
        ChangesStatus::Ready
    }

    fn base(&self) -> Option<&str> {
        Some(&self.0.snapshot.base_ref)
    }

    fn ready(&self) -> Option<&ComparisonResult> {
        Some(&self.0)
    }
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
    let mut result = comparison(Arc::new(before), Arc::new(after));
    let [mut home, desktop, mut clock, clock_desktop, page]: [_; 5] =
        classified(&BASE, &head, &[SCREEN], &[]).try_into().unwrap();
    home.documents[0].before_embed_markup = false;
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
    assemble(result, &before_reads)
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
    let mut result = comparison(Arc::new(before), Arc::new(after));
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
            before_embed_markup: false,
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
    assemble(result, &before_reads)
}

fn assemble(result: ComparisonResult, before_reads: &Mutex<Vec<String>>) -> Build {
    let changes = Ready(result);
    let config = config();
    let mut input = request(&config, changes.0.after.as_ref());
    input.changes = &changes;
    input.viewer = namespace::FONT_FACES
        .iter()
        .enumerate()
        .map(|(index, face)| File {
            path: namespace::viewer(face),
            bytes: format!("face {index}").into(),
        })
        .collect();
    let (stage, writes) = writer(active());
    assembler().assemble(input, stage).unwrap();
    let writes = mem::take(&mut *writes.lock().unwrap());
    let index = readers::index(std::str::from_utf8(writes.sorted()[INDEX]).unwrap()).unwrap();
    let before_reads = mem::take(&mut *before_reads.lock().unwrap());
    Build {
        index,
        writes,
        before_reads,
    }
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
