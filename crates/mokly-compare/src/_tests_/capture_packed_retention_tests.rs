//! Compressed document facts keep large usages within the capture bound.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_graph::cache::Artifact;
use mokly_graph::closure::Closure;
use mokly_graph::document_codec::EncodedView;
use mokly_graph::key::{NodeKind, key};
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_html::composition::Composed;
use mokly_model::axes::ColorScheme;
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props::{ComponentWireValue, StringTag};
use unimock::{MockFn, Unimock, matching};

use crate::capture_producer;

use super::{CaptureSide, capture_with_bound};

#[test]
fn packing_keeps_views_with_usage_larger_than_the_capture_bound() {
    const BOUND: usize = 512 * 1024;
    let routes = [
        "a/index.html",
        "b/index.html",
        "c/index.html",
        "d/index.html",
    ];
    let usage = large_usage();
    let artifact = Arc::new(Artifact {
        bytes: b"<p>Large usage</p>".to_vec(),
        content_type: "text/html".into(),
        fragment: None,
        document: Some(Composed {
            tree: vec![],
            usage: usage.clone(),
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
            repository_loads: Default::default(),
        }),
    });
    assert!(EncodedView::encode(&artifact).unwrap().retained_bytes() > BOUND);
    let plans: BTreeMap<_, _> = routes
        .into_iter()
        .enumerate()
        .map(|(entry, route)| {
            (
                route.into(),
                DocumentPlan {
                    route: route.into(),
                    resource_key: "resource".into(),
                    key: key(NodeKind::Document, &[route.as_bytes()]),
                    entry,
                    viewport: None,
                    color_scheme: ColorScheme::Light,
                    stylesheets: vec![],
                },
            )
        })
        .collect();
    let captured_artifact = artifact.clone();
    let source = Arc::new(Unimock::new((
        capture_producer::collection(),
        RenderGenerationMock::comparison_capture
            .some_call(matching!())
            .returns(None),
        RenderGenerationMock::plans
            .some_call(matching!())
            .returns(plans),
        RenderGenerationMock::resource_routes
            .some_call(matching!())
            .returns(vec![]),
        RenderGenerationMock::check_cancelled
            .each_call(matching!())
            .answers(&|_| Ok(())),
        RenderGenerationMock::comparison_document
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| Ok(captured_artifact.clone())))
            .n_times(routes.len()),
        RenderGenerationMock::closure
            .each_call(matching!(_))
            .answers(&|_, route| {
                Ok(Closure {
                    files: [route.into()].into(),
                    ..Default::default()
                })
            })
            .n_times(routes.len()),
    )));

    let capture = capture_with_bound(source, BOUND, CaptureSide::Head).unwrap();
    let retained = capture.comparison_capture().unwrap();
    assert_eq!(retained.views, routes.len());
    assert!(retained.retained_bytes <= BOUND);
    for route in routes {
        assert_eq!(
            capture.comparison_document(route).unwrap().bytes,
            artifact.bytes
        );
        assert_eq!(
            capture.comparison_usage(route).unwrap().as_ref(),
            Some(&usage)
        );
        assert_eq!(
            capture.closure(route).unwrap().files,
            BTreeSet::from([route.into()])
        );
    }
}

fn large_usage() -> CatalogueUsage {
    let description = "A repeated component description. ".repeat(64);
    CatalogueUsage::Ready {
        instances: (0..384)
            .map(|order| ComponentInstanceRecord {
                key: format!("instance-{order:04}"),
                id: format!("card-{order:04}"),
                component_id: "card".into(),
                owner: ComponentInputOwner::Entry,
                slot_key: None,
                order,
                props: BTreeMap::from([(
                    "description".into(),
                    ComponentWireValue::String(StringTag::Value, description.clone()),
                )]),
                props_key: "card-props".into(),
                source: None,
            })
            .collect(),
        slots: vec![],
        ranges: vec![],
    }
}
