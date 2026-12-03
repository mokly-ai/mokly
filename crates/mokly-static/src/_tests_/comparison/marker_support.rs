//! Mocked catalogue documents and stylesheets for the marker test.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_compare::comparison_types::{DocumentComparison, EntryClassification, ViewKey};
use mokly_graph::cache::Artifact;
use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::{composition::Composed, parse, serialize};
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::{EntryContent, VisualEntry};
use mokly_model::evidence::ViewEvidence;
use mokly_model::review::ReviewState;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;
use mokly_model::usage::CatalogueUsage;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use super::support::catalogue;

pub(super) const LIGHT: ColorScheme = ColorScheme::Light;
pub(super) const PUBLIC_HTML: &[u8] = concat!(
    "<embed src='mokly-generated/public-target/index.html'>",
    "<iframe src='mokly-generated/embedding/index.desktop.html'></iframe>",
)
.as_bytes();
pub(super) const PICTURE_PJP: &[u8] =
    b"<iframe src='mokly-generated/css-target/index.html'></iframe>";
const PUBLIC_FILES: [(&str, &[u8]); 6] = [
    ("wrapper.htm", PUBLIC_HTML),
    (
        "bridge.HTML",
        b"<iframe src='mokly-generated/uppercase-target/index.html'></iframe>",
    ),
    (
        "bridge.shtml",
        b"<iframe src='mokly-generated/shtml-target/index.html'></iframe>",
    ),
    (
        "frameset.htm",
        b"<!doctype html><frameset><frame src='mokly-generated/frame-target/index.html'></frameset>",
    ),
    (
        "quoted.css",
        b"/* <iframe src='mokly-generated/css-target/index.html'></iframe> */",
    ),
    ("picture.pjp", PICTURE_PJP),
];

pub(super) fn visual() -> VisualEntry {
    VisualEntry {
        color_schemes: vec![LIGHT],
        prop_schema: serde_json::from_value(
            json!({"type": "object", "additionalProperties": false, "properties": {}}),
        )
        .unwrap(),
        props: Default::default(),
        controls: BTreeMap::new(),
        control_order: Vec::new(),
    }
}

pub(super) fn generation(
    views: &[(&str, Option<Viewport>, &str)],
    side: ReviewSide,
    stylesheet: &[u8],
    reads: Arc<Mutex<Vec<String>>>,
) -> Unimock {
    generation_with_public_files(views, side, Some(stylesheet), reads, &PUBLIC_FILES)
}

/// Mock a generation with the supplied public files. An after side without a
/// stylesheet supplies only the catalogue and route plans for eligibility checks.
pub(super) fn generation_with_public_files(
    views: &[(&str, Option<Viewport>, &str)],
    side: ReviewSide,
    stylesheet: Option<&[u8]>,
    reads: Arc<Mutex<Vec<String>>>,
    public_files: &[(&str, &[u8])],
) -> Unimock {
    let mut prepared = catalogue("unused");
    let mut plans = BTreeMap::new();
    let mut rendered = BTreeMap::new();
    prepared.model.entries.clear();
    for &(path, viewport, html) in views {
        let mut entry = catalogue(path).model.entries.remove(0);
        entry.content = if viewport.is_none() {
            if path == "note" || (path == "different-kind" && side == ReviewSide::After) {
                EntryContent::Document {
                    color_schemes: vec![LIGHT],
                    resources: vec![],
                }
            } else {
                EntryContent::Page
            }
        } else if path == "embedded" {
            EntryContent::Component {
                visual: visual(),
                element: None,
                slots: vec![],
                supplied_slots: vec![],
                from_stories: false,
                story: None,
            }
        } else {
            EntryContent::Screen {
                visual: visual(),
                address: None,
                use_case_paths: vec![],
            }
        };
        let route = route(path, viewport);
        plans.insert(
            route.clone(),
            DocumentPlan {
                route: route.clone(),
                entry: prepared.model.entries.len(),
                key: NodeKey("c".repeat(64)),
                resource_key: "c".repeat(64),
                viewport,
                color_scheme: LIGHT,
                stylesheets: vec![],
            },
        );
        prepared.model.entries.push(entry);
        rendered.insert(route, rendered_artifact(html));
    }
    let documents = (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
    );
    let render = RenderGenerationMock::render
        .each_call(matching!())
        .answers_arc(Arc::new(move |_, route: &str| {
            reads.lock().unwrap().push(route.to_owned());
            Ok(rendered[route].clone())
        }));
    let has_stylesheet = stylesheet.is_some();
    let bytes = stylesheet.unwrap_or_default().to_vec();
    let resource = GeneratedResourcesMock::resource
        .each_call(matching!("theme.css"))
        .answers_arc(Arc::new(move |_, _| Ok(Some(bytes.clone()))));
    match side {
        ReviewSide::Before => {
            let public_files: BTreeMap<_, _> = public_files
                .iter()
                .map(|&(path, bytes)| (path.to_owned(), bytes.to_vec()))
                .collect();
            let paths = public_files.keys().cloned().collect::<BTreeSet<_>>();
            let generation = (
                documents,
                render,
                resource,
                RenderGenerationMock::resource_routes
                    .each_call(matching!())
                    .returns(vec!["theme.css".to_string()]),
                RenderGenerationMock::public_files
                    .each_call(matching!())
                    .returns(paths),
            );
            if public_files.is_empty() {
                return Unimock::new(generation);
            }
            Unimock::new((
                generation,
                RenderGenerationMock::resource_bytes
                    .each_call(matching!())
                    .answers_arc(Arc::new(move |_, route| {
                        Ok(route
                            .strip_prefix("static/")
                            .and_then(|path| public_files.get(path).cloned()))
                    })),
            ))
        }
        ReviewSide::After if has_stylesheet => Unimock::new((documents, render, resource)),
        ReviewSide::After => Unimock::new(documents),
    }
}

/// Mocked document bytes and tree from the same HTML source.
pub(super) fn rendered_artifact(html: &str) -> Arc<Artifact> {
    Arc::new(Artifact {
        elements: None,
        bytes: rendered_bytes(html),
        content_type: "text/html".into(),
        document: Some(Composed {
            tree: parse::html(DeliveredHtml::document(html)),
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
        fragment: None,
    })
}

/// The bytes of the mocked render of `html`.
pub(super) fn rendered_bytes(html: &str) -> Vec<u8> {
    serialize::html(&parse::html(DeliveredHtml::document(html))).into_bytes()
}

/// The route of a view, or of a page without a viewport.
pub(super) fn route(path: &str, viewport: Option<Viewport>) -> String {
    viewport.map_or_else(
        || routes::document(path, LIGHT),
        |viewport| routes::view(path, viewport, LIGHT),
    )
}

/// One comparison record for each before view, with the facts that the view
/// comparison records: the same path and axes with the same literal HTML on
/// both sides make an equal document. A path in `framed` is marked as holding
/// embed markup, and a path in `unrecorded` gets no record.
pub(super) fn classified(
    before: &[(&str, Option<Viewport>, &str)],
    head: &[(&str, Option<Viewport>, &str)],
    framed: &[&str],
    unrecorded: &[&str],
) -> Vec<EntryClassification> {
    before
        .iter()
        .filter(|(path, _, _)| !unrecorded.contains(path))
        .map(|&(path, viewport, html)| {
            let current = head
                .iter()
                .find(|&&(other, axes, _)| other == path && axes == viewport);
            let route = route(path, viewport);
            EntryClassification {
                kind: viewport.map_or(EntryKind::Page, |_| EntryKind::Screen),
                path: path.into(),
                previous_path: None,
                state: ReviewState::Unchanged,
                included: false,
                reasons: vec![],
                documents: vec![DocumentComparison {
                    key: ViewKey {
                        viewport,
                        color_scheme: LIGHT,
                    },
                    before_route: Some(route.clone()),
                    after_route: current.map(|_| route),
                    state: ReviewState::Unchanged,
                    ignored_ids: vec![],
                    evidence: ViewEvidence {
                        rules: vec![],
                        resources: vec![],
                    },
                    same_document: current.is_some_and(|&(_, _, other)| other == html),
                    before_embed_markup: framed.contains(&path),
                }],
            }
        })
        .collect()
}
