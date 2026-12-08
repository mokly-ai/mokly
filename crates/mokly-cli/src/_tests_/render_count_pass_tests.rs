//! A head-only pass counts its documents against its own plan total.

use std::sync::Arc;

use mokly_compare::build_head_pass::HeadPassInput;
use mokly_compare::comparison_types::{Comparison, ComparisonMock, ViewKey, ViewSink};
use mokly_compare::error::Result;
use mokly_graph::cache::Artifact;
use mokly_graph::types::RenderSummary;
use unimock::{MockFn, Unimock, matching};

use super::render_count_support::{Command, plans};

struct NoWrites;

impl ViewSink for NoWrites {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        _: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        Ok(())
    }
}

#[test]
fn head_pass_publishes_its_plan_total_and_counts_each_reported_read() {
    let command = Command::new();
    let comparison = command.comparison(Arc::new(Unimock::new(
        ComparisonMock::head_pass
            .some_call(matching!(_))
            .answers_arc(Arc::new(|_, input: HeadPassInput<'_>| {
                if let Some(progress) = input.progress {
                    for _ in 0..3 {
                        progress.rendered();
                    }
                }
                Ok(RenderSummary {
                    documents: 3,
                    ..Default::default()
                })
            })),
    )));
    let head = Unimock::new(plans(&[
        "a/index.html",
        "b/index.html",
        "c/index.html",
        "d/index.html",
        "e/index.html",
    ]));

    let summary = comparison.head_pass(HeadPassInput {
        head: &head,
        sink: &NoWrites,
        progress: None,
    });
    assert_eq!(summary.map(|summary| summary.documents).ok(), Some(3));
    assert_eq!(
        *command.reported.lock().unwrap(),
        [(0, 5), (1, 5), (2, 5), (3, 5)]
    );
}
