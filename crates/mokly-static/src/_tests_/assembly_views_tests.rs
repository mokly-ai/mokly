//! Assembly writes streamed documents in route order, whatever order they render in.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::error::GraphError;
use mokly_graph::workers::ComparisonTask;
use mokly_model::namespace;

use super::assembly_views_support::{ROUTES, Schedule, generation, reversed, windowed, written};
use crate::assembly_views::write;
use crate::error::{Error, InternalError};
use crate::stage_support::{active, writer};

#[test]
fn writes_documents_in_route_order_when_they_render_out_of_order() {
    let graph = generation(&ROUTES, &[], Arc::new(reversed));
    let (mut stage, writes) = writer(active());
    write(&graph, &mut BTreeMap::new(), &mut stage).unwrap();
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    let expected: Vec<_> = ROUTES
        .iter()
        .map(|route| namespace::generated(route))
        .collect();
    assert_eq!(order, expected);
    for file in &writes.files {
        let route = file.path.rsplit_once("mokly-generated/").unwrap().1;
        let text = std::str::from_utf8(&file.bytes).unwrap();
        assert!(text.contains(&format!("<h1>{route}</h1>")), "{text}");
    }
}

#[test]
fn returns_the_first_failed_render_in_route_order_and_skips_later_renders() {
    let graph = generation(&ROUTES[..3], &["b/index.html"], Arc::new(windowed));
    let (mut stage, writes) = writer(active());
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(
        matches!(&error, Error::Render { source } if matches!(**source, GraphError::InputsChanged { .. })),
        "{error:?}"
    );
    assert_eq!(written(&writes.lock().unwrap().sorted()), ["a/index.html"]);
}

#[test]
fn a_stream_that_ends_early_fails_instead_of_writing_a_partial_catalogue() {
    fn short(task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
        for index in 0..2 {
            assert!(consumer.admit(index));
            task.run(index);
            assert!(consumer.consume(index));
        }
    }
    let graph = generation(&ROUTES[..2], &[], Arc::new(short));
    let (mut stage, _writes) = writer(active());
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(
        matches!(&error, Error::Internal(InternalError::IncompleteDocuments)),
        "{error:?}"
    );
}

/// Every order of indices, so that a test can finish renders in each of them.
fn orders(items: &[usize]) -> Vec<Vec<usize>> {
    if items.len() <= 1 {
        return vec![items.to_vec()];
    }
    let mut all = Vec::new();
    for (position, first) in items.iter().enumerate() {
        let mut rest = items.to_vec();
        rest.remove(position);
        for mut order in orders(&rest) {
            order.insert(0, *first);
            all.push(order);
        }
    }
    all
}

#[test]
fn returns_the_earliest_failed_route_whatever_order_the_renders_finish_in() {
    let indices: Vec<usize> = (0..ROUTES.len()).collect();
    for order in orders(&indices) {
        let finish = order.clone();
        let schedule: Schedule = Arc::new(move |task, consumer| {
            let admitted = (0..).take_while(|index| consumer.admit(*index)).count();
            for index in &finish {
                task.run(*index);
            }
            for index in 0..admitted {
                if !consumer.consume(index) {
                    break;
                }
            }
        });
        let graph = generation(&ROUTES, &["b/index.html", "c/index.html"], schedule);
        let (mut stage, writes) = writer(active());
        let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
        assert!(
            matches!(&error, Error::Render { source }
                if matches!(&**source, GraphError::InputsChanged { path } if path == &PathBuf::from("b/index.html"))),
            "finish order {order:?}: {error:?}"
        );
        assert_eq!(
            written(&writes.lock().unwrap().sorted()),
            ["a/index.html"],
            "finish order {order:?}"
        );
    }
}
