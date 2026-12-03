//! A complete mocked static assembly with a screen and a changed page.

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
use mokly_model::review_affected::ReviewSide;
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
pub(super) const PAGE: &str = "guide";
pub(super) const DESKTOP: Option<Viewport> = Some(Viewport::Desktop);
pub(super) const MOBILE: Option<Viewport> = Some(Viewport::Mobile);
pub(super) const BEFORE_HOME: &str = "<iframe src='../guide/index.html'></iframe>";
pub(super) const BEFORE_GUIDE: &str = "<p>Old guide</p>";
pub(super) const STYLE: &[u8] = b"p { color: blue; }";
pub(super) const PUBLIC_FILE: &str = "image.svg";
pub(super) const PUBLIC_BYTES: &[u8] = b"<svg></svg>";
const BASE: [View; 3] = [
    (SCREEN, MOBILE, "<p>Mobile home</p>"),
    (SCREEN, DESKTOP, BEFORE_HOME),
    (PAGE, None, BEFORE_GUIDE),
];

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

pub(super) fn build(compares: bool) -> Build {
    let mut head = BASE;
    head[2].2 = "<p>New guide</p>";
    if compares {
        head[1].2 = "<p>New desktop home</p>";
    }
    let before_reads = Arc::new(Mutex::new(Vec::new()));
    let before = generation(&BASE, ReviewSide::Before, false, before_reads.clone());
    let after = generation(&head, ReviewSide::After, compares, Arc::default());
    let mut result = comparison(Arc::new(before), Arc::new(after));
    let mut entries = classified(&BASE, &head, &[SCREEN], &[]);
    let desktop = entries.remove(1);
    entries[0].documents[0].before_embed_markup = false;
    entries[0].documents.extend(desktop.documents);
    for entry in &mut entries {
        for document in &mut entry.documents {
            if !document.same_document {
                document.state = ReviewState::Changed;
                entry.state = ReviewState::Changed;
                entry.included = true;
                entry.reasons = vec![EntryChangeReason::Material];
            }
        }
    }
    result.snapshot.removed_entries.clear();
    result.snapshot.changed_entries = entries
        .iter()
        .filter(|entry| entry.included)
        .map(|entry| entry.path.clone())
        .collect();
    result.review.entries = vec![reviewed_screen(entries[0].state)];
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
    let mut prepared = catalogue(SCREEN);
    prepared.model.entries[0].content = EntryContent::Screen {
        visual: visual(),
        address: None,
        use_case_paths: vec![],
    };
    prepared.model.entries.extend(catalogue(PAGE).model.entries);
    let mut routes = BTreeMap::new();
    let mut documents = BTreeMap::new();
    for &(path, viewport, html) in views {
        let entry = usize::from(path == PAGE);
        let (_, mut plan) = plans(path, entry).pop_first().unwrap();
        plan.route = route(path, viewport);
        plan.viewport = viewport;
        let mut document = rendered_artifact(html);
        if omit_desktop_usage && viewport == DESKTOP {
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
                Ok(documents[route].clone())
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

fn reviewed_screen(state: ReviewState) -> ReviewEntry {
    let address = ReviewEntryAddress {
        path: SCREEN.into(),
        title: SCREEN.into(),
        props: None,
        supplied_slots: None,
    };
    ReviewEntry {
        kind: ReviewKind::Screen,
        path: SCREEN.into(),
        title: SCREEN.into(),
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
