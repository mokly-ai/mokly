//! A mocked static assembly with settled comparison facts for screens and a page.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::ComparisonResult;
use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::Viewport;
use mokly_model::catalogue::EntryContent;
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
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::assembly::Assembler;
use crate::assembly_support::{assembler, config, request};
use crate::changes::ChangeState;
use crate::stage_support::{Writes, active, writer};

use super::marker_support::{classified, rendered_artifact, route, visual};
use super::marker_views::View;
use super::support::{catalogue, comparison, plans};

pub(super) const SCREEN: &str = "home";
/// The screen whose Mobile view changes only inside an ignored region.
pub(super) const CLOCK: &str = "clock";
pub(super) const PAGE: &str = "guide";
pub(super) const DESKTOP: Option<Viewport> = Some(Viewport::Desktop);
pub(super) const MOBILE: Option<Viewport> = Some(Viewport::Mobile);
pub(super) const BEFORE_HOME: &str = "<iframe src='../guide/index.html'></iframe>";
pub(super) const BEFORE_GUIDE: &str = "<p>Old guide</p>";
pub(super) const STYLE: &[u8] = b"p { color: blue; }";
pub(super) const PUBLIC_FILE: &str = "image.svg";
pub(super) const PUBLIC_BYTES: &[u8] = b"<svg></svg>";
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
    let before = generation(&BASE, ReviewSide::Before, false, before_reads.clone());
    let after = generation(
        &head,
        ReviewSide::After,
        matches!(&case, Case::IndexView),
        Arc::default(),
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

fn generation(
    views: &[View],
    side: ReviewSide,
    omit_desktop_usage: bool,
    reads: Arc<Mutex<Vec<String>>>,
) -> Unimock {
    let mut prepared = catalogue(PAGE);
    for path in [SCREEN, CLOCK] {
        let mut entry = catalogue(path).model.entries.remove(0);
        entry.content = EntryContent::Screen {
            visual: visual(),
            address: None,
            use_case_paths: vec![],
        };
        prepared.model.entries.push(entry);
    }
    let mut routes = BTreeMap::new();
    let mut documents = BTreeMap::new();
    for &(path, viewport, html) in views {
        let entry = prepared
            .model
            .entries
            .iter()
            .position(|entry| entry.metadata.path == path)
            .unwrap();
        let (_, mut plan) = plans(path, entry).pop_first().unwrap();
        plan.route = route(path, viewport);
        plan.viewport = viewport;
        let mut document = rendered_artifact(html);
        if omit_desktop_usage && path == SCREEN && viewport == DESKTOP {
            Arc::get_mut(&mut document)
                .unwrap()
                .document
                .as_mut()
                .unwrap()
                .usage = CatalogueUsage::Unavailable;
        }
        documents.insert(plan.route.clone(), document);
        routes.insert(plan.route.clone(), plan);
    }
    let before = side == ReviewSide::Before;
    let render_reads = reads.clone();
    let documents = Arc::new(documents);
    let rendered = documents.clone();
    let graph = (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(routes),
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                render_reads.lock().unwrap().push(route.to_owned());
                Ok(rendered[route].clone())
            })),
        RenderGenerationMock::resource_routes
            .each_call(matching!())
            .returns(
                before
                    .then(|| "theme.css".to_owned())
                    .into_iter()
                    .collect::<Vec<_>>(),
            ),
        RenderGenerationMock::public_files
            .each_call(matching!())
            .returns(
                before
                    .then(|| PUBLIC_FILE.to_owned())
                    .into_iter()
                    .collect::<BTreeSet<_>>(),
            ),
    );
    if !before {
        return Unimock::new(graph);
    }
    let stylesheet_reads = reads.clone();
    Unimock::new((
        graph,
        RenderGenerationMock::comparison_usage
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                Ok(documents[route]
                    .document
                    .as_ref()
                    .map(|document| document.usage.clone()))
            })),
        GeneratedResourcesMock::resource
            .each_call(matching!("theme.css"))
            .answers_arc(Arc::new(move |_, path| {
                stylesheet_reads.lock().unwrap().push(path.to_owned());
                Ok(Some(STYLE.to_vec()))
            })),
        RenderGenerationMock::resource_bytes
            .each_call(matching!((path) if *path == format!("static/{PUBLIC_FILE}")))
            .answers_arc(Arc::new(move |_, path| {
                reads.lock().unwrap().push(path.to_owned());
                Ok(Some(PUBLIC_BYTES.to_vec()))
            })),
    ))
    .no_verify_in_drop()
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
