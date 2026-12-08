//! The `output.views` records of the head-only pass, and its guard for a generation with no
//! view pass session.

use std::collections::BTreeMap;

use mokly_compare::error::Error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::RenderGenerationMock;
use mokly_test_support::capture::Trace;
use unimock::{MockFn, Unimock, matching};

use super::head_pass_support::{
    Events, HeadWrites, broken, composed, engine, five_pages, head_pass, probe,
};
use super::support::{self, prepare_with_composers};

/// The fields of the one `output.views` span that the trace closed.
fn views_span(trace: &Trace) -> BTreeMap<String, String> {
    let spans = trace.closed("output.views");
    assert_eq!(spans.len(), 1, "spans were {spans:?}");
    spans[0].fields.clone()
}

#[test]
fn a_failed_head_pass_closes_its_span_with_error_and_counts_only_successful_reads() {
    let fixture = five_pages();
    fixture.edit("specs/b.page.html", &broken("b-missing"));
    let sides = support::prepare(&fixture);
    let trace = Trace::default();

    let result = trace.in_scope(|| head_pass(&engine(), &sides[1], &HeadWrites::default(), None));
    assert!(
        matches!(
            &result,
            Err(Error::Graph {
                source: GraphError::Attempt { .. }
            })
        ),
        "{result:?}"
    );
    let fields = views_span(&trace);
    assert_eq!(fields["status"], "error", "fields were {fields:?}");
    assert_eq!(fields["views"], "5", "fields were {fields:?}");
    assert_eq!(fields["head_documents"], "5", "fields were {fields:?}");
    assert_eq!(fields["head_renders"], "4", "fields were {fields:?}");
}

#[test]
fn a_second_head_pass_over_one_session_counts_no_composed_read() {
    let fixture = five_pages();
    let events = Events::default();
    let sides = prepare_with_composers(&fixture, probe(&events));
    let pass = || {
        let trace = Trace::default();
        let result =
            trace.in_scope(|| head_pass(&engine(), &sides[1], &HeadWrites::default(), None));
        assert!(result.is_ok(), "{result:?}");
        views_span(&trace)
    };

    let first = pass();
    let second = pass();
    assert_eq!([&first["status"], &second["status"]], ["ok", "ok"]);
    assert_eq!(
        [&first["head_documents"], &second["head_documents"]],
        ["5", "5"]
    );
    assert_eq!(
        [&first["head_renders"], &second["head_renders"]],
        ["5", "0"]
    );
    assert_eq!(composed(&events), ["a", "b", "c", "d", "e"]);
}

#[test]
fn a_generation_with_no_view_pass_session_fails_as_unsupported() {
    let head = Unimock::new(
        RenderGenerationMock::view_pass_session
            .next_call(matching!())
            .returns(None),
    );

    let result = head_pass(&engine(), &head, &HeadWrites::default(), None);
    assert!(
        matches!(
            &result,
            Err(Error::Graph {
                source: GraphError::Internal(InternalError::ViewPassUnsupported)
            })
        ),
        "{result:?}"
    );
}
