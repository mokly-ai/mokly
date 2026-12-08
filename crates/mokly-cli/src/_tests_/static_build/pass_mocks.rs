//! The render, assembly, and phase doubles of each pass kind.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_static::assembly::{AssemblerMock, Assembly};
use mokly_static::assembly_pass::{PassChanges, ViewOutput};
use unimock::{MockFn, Unimock, matching};

use crate::build::{
    BuildChanges, BuildError, BuildServiceMock, BuildSummary, PassViews, PreparedBuild,
};
use crate::static_build::PhasesMock;

use super::support::{Case, artifact, config, record, step, warning};

type Events = Arc<Mutex<Vec<&'static str>>>;

/// The render opens the stage of its pass and returns the Changes of the case. A
/// head-only pass also records the end of the render, after its stage opened.
pub(super) fn render(case: Case, events: Events, graph: Arc<Unimock>) -> Unimock {
    Unimock::new(
        BuildServiceMock::prepare
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, stage| {
                record(&events, "render");
                if case.fail == "render" {
                    return Err(BuildError::Viewer);
                }
                let writer = stage.unwrap().open(graph.as_ref())?;
                let views = Some(if case.has_base() {
                    PassViews::with_base(
                        ViewOutput::new(writer, graph.clone(), graph.clone()).unwrap(),
                    )
                } else {
                    PassViews::head(ViewOutput::head_only(writer, graph.clone()))
                });
                if !case.has_base() {
                    record(&events, "rendered");
                }
                Ok(PreparedBuild {
                    config: config(),
                    generation: graph.clone(),
                    summary: BuildSummary {
                        changes: changes(case),
                        documents: 1,
                        counts: BTreeMap::new(),
                        warnings: if case.warnings {
                            vec![warning()]
                        } else {
                            vec![]
                        },
                    },
                    views,
                })
            })),
    )
}

fn changes(case: Case) -> BuildChanges {
    if case.unavailable {
        BuildChanges::Unavailable {
            base_ref: "base".into(),
            base_commit: "a".repeat(40),
            reason: "base unavailable".into(),
            diagnostics: Vec::new(),
        }
    } else if case.has_base() {
        super::ready_tests::changes()
    } else {
        BuildChanges::Disabled
    }
}

/// Every assembly takes the pass views. A `head_only_pass` case records the Changes
/// that the assembly got in the event name.
pub(super) fn assembler(case: Case, events: Events) -> Unimock {
    Unimock::new(
        AssemblerMock::assemble_pass
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, input: Assembly<'_>, _, changes| {
                let event = match (case.head_only_pass, &changes) {
                    (false, _) => "assemble",
                    (true, PassChanges::Disabled) => "assemble-disabled",
                    (true, PassChanges::Ready(_)) => "assemble-ready",
                    (true, PassChanges::Unavailable(_)) => "assemble-unavailable",
                };
                record(&events, event);
                step(case, "assemble")?;
                let expected = if case.unavailable {
                    "unavailable"
                } else if case.has_base() {
                    "ready"
                } else {
                    "disabled"
                };
                let actual = match changes {
                    PassChanges::Disabled => "disabled",
                    PassChanges::Ready(_) => "ready",
                    PassChanges::Unavailable(_) => "unavailable",
                };
                assert_eq!(actual, expected);
                if let Some(metadata) = input.publication {
                    assert_eq!(metadata.exported_at, "2026-10-15T12:00:00.000Z");
                }
                Ok(artifact())
            })),
    )
}

/// A head-only pass reports its warnings, and reports Changes only when the
/// base preparation made them unavailable.
pub(super) fn head_only_phases(case: Case, events: Events) -> Unimock {
    let warnings = events.clone();
    let phases = (
        PhasesMock::start.each_call(matching!(_)).returns(()),
        PhasesMock::warnings
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| record(&warnings, "warnings"))),
    );
    if case.unavailable {
        Unimock::new((
            phases,
            PhasesMock::changes
                .next_call(
                    matching!((changes) if matches!(changes, BuildChanges::Unavailable { .. })),
                )
                .answers_arc(Arc::new(move |_, _| record(&events, "changes"))),
        ))
    } else {
        Unimock::new(phases)
    }
}
