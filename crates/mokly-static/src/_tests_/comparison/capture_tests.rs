//! Cancellation fences precede every document and resource read.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_compare::projection_index;

use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::axes::Viewport;
use mokly_model::review::ReviewEntryAddress;
use mokly_model::review_affected::ReviewSide;
use mokly_model::{projection, routes};
use unimock::{MockFn, Unimock, matching};

use crate::comparison_files;
use crate::error::Error;
use crate::stage_support::{active, writer_without_files};
use crate::transaction::CancellationMock;

use super::marker_support::{LIGHT, generation};
use super::support::plans;

#[test]
fn cancellation_precedes_document_generated_resource_and_authored_resource_reads() {
    for phase in 0..3 {
        let graph = match phase {
            0 => Unimock::new(
                RenderGenerationMock::plans
                    .next_call(matching!())
                    .returns(plans("home", 0)),
            ),
            1 => Unimock::new((
                RenderGenerationMock::plans
                    .next_call(matching!())
                    .returns(BTreeMap::new()),
                RenderGenerationMock::resource_routes
                    .next_call(matching!())
                    .returns(vec!["styles.css".into()]),
            )),
            _ => Unimock::new((
                RenderGenerationMock::plans
                    .next_call(matching!())
                    .returns(BTreeMap::new()),
                RenderGenerationMock::resource_routes
                    .next_call(matching!())
                    .returns(vec![]),
                RenderGenerationMock::public_files
                    .next_call(matching!())
                    .returns(BTreeSet::from(["logo.svg".into()])),
            )),
        };
        let cancellation = Unimock::new(
            CancellationMock::requested
                .next_call(matching!())
                .returns(true),
        );
        let mut stage = writer_without_files(cancellation);
        let mut pending = stage.comparison().unwrap();
        assert!(matches!(
            comparison_files::write_before(
                &graph,
                &graph,
                &mut BTreeMap::new(),
                &BTreeMap::new(),
                &mut pending,
            ),
            Err(Error::Cancelled)
        ));
        assert!(stage.entries().is_empty());
    }
}

#[test]
fn absent_generated_and_authored_resources_keep_the_missing_route() {
    for authored in [false, true] {
        let graph = if authored {
            Unimock::new((
                RenderGenerationMock::plans
                    .next_call(matching!())
                    .returns(BTreeMap::new()),
                RenderGenerationMock::resource_routes
                    .next_call(matching!())
                    .returns(vec![]),
                RenderGenerationMock::public_files
                    .next_call(matching!())
                    .returns(BTreeSet::from(["logo.svg".into()])),
                RenderGenerationMock::resource_bytes
                    .next_call(matching!("static/logo.svg"))
                    .returns(Ok(None)),
            ))
        } else {
            Unimock::new((
                RenderGenerationMock::plans
                    .next_call(matching!())
                    .returns(BTreeMap::new()),
                RenderGenerationMock::resource_routes
                    .next_call(matching!())
                    .returns(vec!["styles.css".into()]),
                GeneratedResourcesMock::resource
                    .next_call(matching!("styles.css"))
                    .returns(Ok(None)),
            ))
        };
        let cancellation = Unimock::new(
            CancellationMock::requested
                .next_call(matching!())
                .returns(false),
        );
        let mut stage = writer_without_files(cancellation);
        let error = comparison_files::write_before(
            &graph,
            &graph,
            &mut BTreeMap::new(),
            &BTreeMap::new(),
            &mut stage.comparison().unwrap(),
        )
        .unwrap_err();
        assert!(
            matches!(error, Error::Invalid { path } if path == if authored { "static/logo.svg" } else { "styles.css" })
        );
    }
}

#[test]
fn a_failed_head_render_on_an_eligible_route_fails_the_before_write() {
    let before = generation(
        &[("home", Some(Viewport::Desktop), "<p>Same</p>")],
        ReviewSide::Before,
        b"",
        Default::default(),
    )
    .no_verify_in_drop();
    let plans = before.plans();
    let route = routes::view("home", Viewport::Desktop, LIGHT);
    let head = Unimock::new((
        RenderGenerationMock::plans
            .some_call(matching!())
            .returns(plans.clone()),
        RenderGenerationMock::render
            .some_call(matching!())
            .answers_arc(Arc::new(move |_, path: &str| {
                assert_eq!(path, route);
                Err(GraphError::InputsChanged {
                    path: "specs/home.screen.html".into(),
                })
            })),
    ));
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let model = &before.catalogue().model;
    let keys = projection_index::keys(&before);
    let index = projection::index(model, &keys, &publication);
    let mut details = projection::pending_details(model, &index, &keys);
    details.get_mut("home").unwrap().before = Some(ReviewEntryAddress {
        path: "home".into(),
        title: "Home".into(),
        props: None,
        supplied_slots: None,
    });
    let mut stage = writer_without_files(active());
    let result = comparison_files::write_before(
        &before,
        &head,
        &mut details,
        &BTreeMap::new(),
        &mut stage.comparison().unwrap(),
    );
    assert!(
        matches!(&result, Err(Error::InputsChanged { path }) if path == Path::new("specs/home.screen.html")),
        "expected a mapped input error, got {result:?}"
    );
}
