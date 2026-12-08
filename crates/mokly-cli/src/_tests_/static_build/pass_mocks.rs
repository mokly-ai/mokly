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

/// The render opens the stage of a ready case and returns the Changes of the case.
/// A head-only pass also records the end of the render.
pub(super) fn render(case: Case, events: Events, graph: Arc<Unimock>) -> Unimock {
    Unimock::new(
        BuildServiceMock::prepare
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, stage| {
                record(&events, "render");
                if case.fail == "render" {
                    return Err(BuildError::Viewer);
                }
                let views = if case.ready {
                    let writer = stage.unwrap().open(graph.as_ref())?;
                    Some(if case.head_only_pass {
                        PassViews::head(ViewOutput::head_only(writer, graph.clone()))
                    } else {
                        PassViews::with_base(
                            ViewOutput::new(writer, graph.clone(), graph.clone()).unwrap(),
                        )
                    })
                } else {
                    None
                };
                if case.head_only_pass {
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
    } else if case.ready && !case.head_only_pass {
        super::ready_tests::changes()
    } else {
        BuildChanges::Disabled
    }
}

/// The assembly of a ready case takes the pass views. A head-only pass records
/// the Changes that the assembly got in the event name.
pub(super) fn assembler(case: Case, events: Events) -> Unimock {
    let assemble = move |input: Assembly<'_>, event: &'static str, ready: bool| {
        record(&events, event);
        step(case, "assemble")?;
        assert_eq!(ready, case.ready && !case.head_only_pass);
        if let Some(metadata) = input.publication {
            assert_eq!(metadata.exported_at, "2026-10-15T12:00:00.000Z");
        }
        Ok(artifact())
    };
    if case.ready {
        Unimock::new(
            AssemblerMock::assemble_pass
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, input, _, changes| {
                    let event = match (case.head_only_pass, &changes) {
                        (false, _) => "assemble",
                        (true, PassChanges::Disabled) => "assemble-disabled",
                        (true, PassChanges::Ready(_)) => "assemble-ready",
                        (true, PassChanges::Unavailable(_)) => "assemble-unavailable",
                    };
                    assemble(input, event, matches!(changes, PassChanges::Ready(_)))
                })),
        )
    } else {
        Unimock::new(
            AssemblerMock::assemble
                .some_call(matching!(_, _, None))
                .answers_arc(Arc::new(move |_, input, _, _| {
                    assemble(input, "assemble", false)
                })),
        )
    }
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
