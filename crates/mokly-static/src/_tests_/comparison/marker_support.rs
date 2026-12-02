//! Mocked catalogue documents and stylesheets for the marker test.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::cache::Artifact;
use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::{composition::Composed, parse, serialize};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{EntryContent, VisualEntry};
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;
use mokly_model::usage::CatalogueUsage;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use super::support::catalogue;

pub(super) const LIGHT: ColorScheme = ColorScheme::Light;
pub(super) const PUBLIC_HTML: &[u8] = b"<embed src='mokly-generated/public-target/index.html'>";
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
    (
        "picture.pjp",
        b"<iframe src='mokly-generated/css-target/index.html'></iframe>",
    ),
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
        let route = viewport.map_or_else(
            || routes::document(path, LIGHT),
            |viewport| routes::view(path, viewport, LIGHT),
        );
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
        let tree = parse::html(DeliveredHtml::document(html));
        rendered.insert(
            route,
            Arc::new(Artifact {
                bytes: serialize::html(&tree).into_bytes(),
                content_type: "text/html".into(),
                document: Some(Composed {
                    tree,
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
            }),
        );
    }
    let documents = (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
        RenderGenerationMock::render
            .each_call(matching!())
            .answers_arc(Arc::new(move |_, route: &str| {
                reads.lock().unwrap().push(route.to_owned());
                Ok(rendered[route].clone())
            })),
    );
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
            Unimock::new((
                documents,
                resource,
                RenderGenerationMock::resource_routes
                    .each_call(matching!())
                    .returns(vec!["theme.css".to_string()]),
                RenderGenerationMock::public_files
                    .each_call(matching!())
                    .returns(paths),
                RenderGenerationMock::resource_bytes
                    .each_call(matching!())
                    .answers_arc(Arc::new(move |_, route| {
                        Ok(route
                            .strip_prefix("static/")
                            .and_then(|path| public_files.get(path).cloned()))
                    })),
            ))
        }
        ReviewSide::After if has_stylesheet => Unimock::new((documents, resource)),
        ReviewSide::After => Unimock::new(documents),
    }
}
