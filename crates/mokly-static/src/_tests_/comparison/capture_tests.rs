//! Cancellation fences precede every document and resource read.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_facts::DocumentFacts;
use crate::comparison_files;
use crate::error::Error;
use crate::stage_support::{Writes, active, writer, writer_without_files};
use crate::transaction::CancellationMock;

use super::marker_support::{classified, generation_with_public_files, rendered_artifact};
use super::support::{catalogue, comparison, plans};

/// A copied public file that embeds the equal page of the last phase.
const FRAME: (&str, &[u8]) = (
    "frame.html",
    b"<iframe src='mokly-generated/home/index.html'></iframe>",
);

/// The strict mocks have no `render` clause, so a read after the cancellation fails.
#[test]
fn cancellation_precedes_document_generated_resource_and_authored_resource_reads() {
    let public_snapshot = format!(
        "{}{}",
        routes::comparison_generation(".pending"),
        routes::comparison_snapshot(ReviewSide::Before, FRAME.0)
    );
    let cancelled = || {
        let stage = writer_without_files(Unimock::new(
            CancellationMock::requested
                .next_call(matching!())
                .returns(true),
        ));
        (stage, Arc::new(Mutex::new(Writes::default())))
    };
    for phase in 0..4 {
        let mut result = comparison(Arc::new(Unimock::new(())), Arc::new(Unimock::new(())));
        let (graph, (mut stage, writes), written) = match phase {
            0 => (
                Unimock::new(
                    RenderGenerationMock::plans
                        .next_call(matching!())
                        .returns(plans("home", 0)),
                ),
                cancelled(),
                vec![],
            ),
            1 => (
                Unimock::new((
                    RenderGenerationMock::plans
                        .next_call(matching!())
                        .returns(BTreeMap::new()),
                    RenderGenerationMock::resource_routes
                        .next_call(matching!())
                        .returns(vec!["styles.css".into()]),
                )),
                cancelled(),
                vec![],
            ),
            2 => (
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
                )),
                cancelled(),
                vec![],
            ),
            _ => {
                let home = [("home", None, "<p>Home</p>")];
                result.entries = classified(&home, &home, &[], &[]);
                (
                    Unimock::new((
                        RenderGenerationMock::catalogue
                            .each_call(matching!())
                            .returns(catalogue("home")),
                        RenderGenerationMock::plans
                            .each_call(matching!())
                            .returns(plans("home", 0)),
                        RenderGenerationMock::resource_routes
                            .next_call(matching!())
                            .returns(vec![]),
                        RenderGenerationMock::public_files
                            .next_call(matching!())
                            .returns(BTreeSet::from([FRAME.0.into()])),
                        RenderGenerationMock::resource_bytes
                            .next_call(matching!())
                            .returns(Ok(Some(FRAME.1.to_vec()))),
                    )),
                    writer(Unimock::new((
                        CancellationMock::requested
                            .next_call(matching!())
                            .returns(false)
                            .n_times(3),
                        CancellationMock::requested
                            .next_call(matching!())
                            .returns(true),
                    ))),
                    vec![public_snapshot.clone()],
                )
            }
        };
        let mut pending = stage.comparison().unwrap();
        assert!(
            matches!(
                comparison_files::write_before(
                    &graph,
                    &graph,
                    &DocumentFacts::new(&result),
                    &mut BTreeMap::new(),
                    &BTreeMap::new(),
                    &mut pending,
                ),
                Err(Error::Cancelled)
            ),
            "phase {phase}"
        );
        assert!(stage.entries().is_empty());
        let paths: Vec<_> = writes
            .lock()
            .unwrap()
            .files
            .iter()
            .map(|file| file.path.clone())
            .collect();
        assert_eq!(paths, written, "phase {phase}");
    }
}

#[test]
fn absent_generated_and_authored_resources_keep_the_missing_route() {
    let embedder = (
        "embedder",
        None,
        "<iframe src='../home/index.html'></iframe>",
    );
    let home = ("home", None, "<p>Home</p>");
    let before = [embedder, home];
    let head = [("embedder", None, "<p>Current page</p>"), home];
    for (authored, missing) in [(false, "styles.css"), (true, "static/logo.svg")] {
        let mut prepared = catalogue("embedder");
        prepared
            .model
            .entries
            .extend(catalogue("home").model.entries);
        let mut document_plans = plans("embedder", 0);
        document_plans.extend(plans("home", 1));
        let documents = (
            RenderGenerationMock::catalogue
                .each_call(matching!())
                .returns(prepared),
            RenderGenerationMock::plans
                .each_call(matching!())
                .returns(document_plans),
            RenderGenerationMock::render
                .some_call(matching!("embedder/index.html"))
                .returns(Ok(rendered_artifact(embedder.2))),
        );
        let graph = if authored {
            Unimock::new((
                documents,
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
                documents,
                RenderGenerationMock::resource_routes
                    .next_call(matching!())
                    .returns(vec!["styles.css".into()]),
                GeneratedResourcesMock::resource
                    .next_call(matching!("styles.css"))
                    .returns(Ok(None)),
            ))
        };
        let current =
            generation_with_public_files(&head, ReviewSide::After, None, Default::default(), &[]);
        let mut result = comparison(Arc::new(graph), Arc::new(current));
        result.entries = classified(&before, &head, &["embedder"], &[]);
        let (mut stage, _) = writer(active());
        let error = comparison_files::write_before(
            result.before.as_ref(),
            result.after.as_ref(),
            &DocumentFacts::new(&result),
            &mut BTreeMap::new(),
            &BTreeMap::new(),
            &mut stage.comparison().unwrap(),
        )
        .unwrap_err();
        assert!(
            matches!(&error, Error::Invalid { path } if path == missing),
            "expected missing {missing}, got {error:?}"
        );
    }
}
