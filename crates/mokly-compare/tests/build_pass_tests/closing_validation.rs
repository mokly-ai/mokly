//! Closing validation can reject the base after the pass writes both sides.

use mokly_compare::build_comparison::PassFailure;
use mokly_compare::comparison_steps::Step;
use mokly_graph::error::GraphError;

use super::engine_support::Fixture;
use super::support::{Progress, Writes, run};
use super::{AFTER, BEFORE};

#[test]
fn a_base_fragment_failure_at_close_discards_before_writes() {
    let link = BEFORE.replace(
        "<p>Before</p>",
        r#"<a href="mock:target#summary">Summary</a>"#,
    );
    let fixture = Fixture::new(&[
        ("specs/a.page.html", &link),
        ("specs/target.page.html", BEFORE),
    ]);
    fixture.edit(
        "specs/target.page.html",
        &AFTER.replace("<p>After</p>", r#"<p id="summary">After</p>"#),
    );

    let sink = Writes::default();
    let steps = Progress::default();
    let pass = run(&fixture, &sink, &steps).unwrap();

    let Err(PassFailure::Base(GraphError::Attempt { failures, .. })) = pass.comparison else {
        panic!("expected a base validation failure");
    };
    let [GraphError::Invalid { message, .. }] = failures.as_slice() else {
        panic!("expected one missing fragment failure, got {failures:?}");
    };
    assert_eq!(
        message,
        "a/index.html: logical fragment \"summary\" is missing from target/index.html"
    );
    assert_eq!(pass.head.documents, 2);
    assert_eq!(*steps.0.lock().unwrap(), [Step::Rendering]);
    assert_eq!(
        sink.routes.into_inner(),
        [
            (None, Some("a/index.html".into())),
            (None, Some("target/index.html".into())),
        ]
    );
}
