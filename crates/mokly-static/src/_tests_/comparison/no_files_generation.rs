//! Mocked render plans, documents, and resources for the static comparison fixture.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::Viewport;
use mokly_model::catalogue::EntryContent;
use mokly_model::review_affected::ReviewSide;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use super::marker_support::{rendered_artifact, route, visual};
use super::marker_views::View;
use super::support::{catalogue, plans};

pub(super) const SCREEN: &str = "home";
/// The screen whose Mobile view changes only inside an ignored region.
pub(super) const CLOCK: &str = "clock";
pub(super) const PAGE: &str = "guide";
pub(super) const DESKTOP: Option<Viewport> = Some(Viewport::Desktop);
pub(super) const MOBILE: Option<Viewport> = Some(Viewport::Mobile);
pub(super) const STYLE: &[u8] = b"p { color: blue; }";
pub(super) const PUBLIC_FILE: &str = "image.svg";
pub(super) const PUBLIC_BYTES: &[u8] = b"<svg></svg>";

/// Mock the prepared catalogue, route plans, and file reads for one side.
pub(super) fn generation(
    views: &[View],
    side: ReviewSide,
    omit_desktop_usage: bool,
    reads: Arc<Mutex<Vec<String>>>,
    moved_from: Option<&str>,
) -> Unimock {
    let page = views
        .iter()
        .find(|(_, viewport, _)| viewport.is_none())
        .unwrap()
        .0;
    let mut prepared = catalogue(page);
    let metadata = &mut prepared.model.entries[0].metadata;
    metadata.title = PAGE.into();
    metadata.moved_from = moved_from.map(str::to_owned);
    for path in [SCREEN, CLOCK]
        .into_iter()
        .filter(|path| views.iter().any(|view| view.0 == *path))
    {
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
