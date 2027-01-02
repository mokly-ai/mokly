//! Each fixture declares only boundaries its scenario can reach.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_graph::types::RenderGenerationMock;
use mokly_static::assembly::{AssemblerMock, Assembly};
use mokly_static::assembly_pass::PassChanges;
use mokly_static::error::Error;
use mokly_static::fingerprint::InputTreeMock;
use mokly_static::transaction::TransactionMock;
use unimock::{MockFn, Unimock, matching};

use crate::build::{BuildError, BuildServiceMock};
use crate::build_attempt::BuildAttempt;
use crate::cancellation::{Cancellation, CancellationMock};
use crate::static_build::{Builder, DrainMock, TimestampMock};

use super::support::{Case, artifact, catalogue, open_stage, prepared, record, step, warning};
use super::warning_support::{AssemblyCase, WarningReports, phases};

pub(super) fn mocks(case: Case, events: Arc<Mutex<Vec<&'static str>>>) -> (Builder, Unimock) {
    mocks_with_cancellation(case, events, None)
}

pub(super) fn mocks_with_cancellation(
    case: Case,
    events: Arc<Mutex<Vec<&'static str>>>,
    supplied: Option<Arc<dyn Cancellation>>,
) -> (Builder, Unimock) {
    build_mocks(case, events, supplied, WarningReports::default())
}

pub(super) fn mocks_with_reports(
    case: Case,
    events: Arc<Mutex<Vec<&'static str>>>,
    reports: WarningReports,
) -> (Builder, Unimock) {
    build_mocks(case, events, None, reports)
}

fn build_mocks(
    case: Case,
    events: Arc<Mutex<Vec<&'static str>>>,
    supplied: Option<Arc<dyn Cancellation>>,
    reports: WarningReports,
) -> (Builder, Unimock) {
    let renders = case.fail != "fingerprint";
    let protects = !matches!(case.fail, "fingerprint" | "render");
    let stages = protects && case.fail != "protect";
    let assembles = stages && case.fail != "stage";
    let verifies = assembles
        && case.fail != "assemble"
        && case.assembly != AssemblyCase::TooLarge
        && !(case.strict && (case.warnings || case.assembly == AssemblyCase::Warn));
    let checks_base = verifies
        && case.ready
        && case.fail != "verify"
        && !case.final_fingerprint_fails
        && !case.input_changes;
    let finished = verifies && !matches!(case.fail, "verify" | "verify-base");
    let installs = finished
        && !case.cancelled
        && !case.stop_fails
        && !case.final_fingerprint_fails
        && !case.input_changes;
    let graph = Arc::new(if !protects {
        Unimock::new(())
    } else {
        Unimock::new(
            RenderGenerationMock::catalogue
                .each_call(matching!())
                .returns(catalogue()),
        )
    });
    let render = if !renders {
        Unimock::new(())
    } else {
        let events = events.clone();
        Unimock::new(
            BuildServiceMock::prepare
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, _, _, stage| {
                    record(&events, "render");
                    BuildAttempt {
                        outcome: prepared(case, &graph, stage),
                        warnings: if case.warnings {
                            vec![warning()]
                        } else {
                            vec![]
                        },
                    }
                })),
        )
    };
    let assembler = if !assembles {
        Unimock::new(())
    } else {
        let events = events.clone();
        let assemble = Arc::new(move |input: Assembly<'_>, ready| {
            record(&events, "assemble");
            step(case, "assemble")?;
            assert_eq!(ready, case.ready);
            if let Some(metadata) = input.publication {
                assert_eq!(metadata.exported_at, "2026-10-15T12:00:00.000Z");
            }
            case.assembly.emit(input.warnings)?;
            Ok(artifact())
        });
        let pass_assemble = assemble.clone();
        let pass = AssemblerMock::assemble_pass
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, input, _, changes| {
                pass_assemble(input, matches!(changes, PassChanges::Ready(_)))
            }));
        let head_assemble = assemble.clone();
        let head = AssemblerMock::assemble
            .some_call(matching!(_, _, None))
            .answers_arc(Arc::new(move |_, input, _, _| head_assemble(input, false)));
        if case.ready {
            Unimock::new(pass)
        } else {
            Unimock::new(head)
        }
    };
    let capture_events = events.clone();
    let begin = InputTreeMock::begin
        .some_call(matching!(_, _))
        .answers_arc(Arc::new(move |_, _, _| {
            record(&capture_events, "fingerprint");
            step(case, "fingerprint")
        }));
    let inputs = if !verifies {
        Unimock::new(begin)
    } else {
        let events = events.clone();
        let base_events = events.clone();
        let verify_base = InputTreeMock::verify_base
            .some_call(matching!())
            .answers_arc(Arc::new(move |_| {
                record(&base_events, "verify-base");
                step(case, "verify-base")
            }));
        let verify = (
            begin,
            InputTreeMock::verify
                .some_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    record(&events, "verify");
                    step(case, "verify")?;
                    if case.final_fingerprint_fails {
                        return Err(Error::Unexpected {
                            path: "/changed".into(),
                        });
                    }
                    if case.input_changes {
                        return Err(Error::InputsChanged {
                            path: "/repo/specs/home.screen.html".into(),
                        });
                    }
                    Ok(())
                })),
        );
        if checks_base {
            Unimock::new((verify, verify_base))
        } else {
            Unimock::new(verify)
        }
    };
    let drain = {
        let drained = events.clone();
        let stop = DrainMock::stop
            .some_call(matching!())
            .answers_arc(Arc::new(move |_| {
                record(&drained, "stop");
                if case.stop_fails {
                    Err(BuildError::Viewer)
                } else {
                    Ok(())
                }
            }));
        if case.ready && assembles {
            let events = events.clone();
            Unimock::new((
                DrainMock::release_idle
                    .next_call(matching!())
                    .answers_arc(Arc::new(move |_| record(&events, "release-idle"))),
                stop,
            ))
        } else {
            Unimock::new(stop)
        }
    };
    let phases = phases(case, renders, stages, assembles, events.clone(), reports);
    let cancellation = supplied.unwrap_or_else(|| {
        let drained = events.clone();
        let queried = events.clone();
        Arc::new(Unimock::new((
            CancellationMock::drain
                .some_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    record(&drained, "signals");
                })),
            CancellationMock::requested
                .some_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    record(&queried, "cancelled");
                    case.cancelled
                })),
        )))
    });
    let timestamp = if !case.publication || !stages {
        Unimock::new(())
    } else {
        let events = events.clone();
        Unimock::new(
            TimestampMock::now
                .some_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    record(&events, "timestamp");
                    "2026-10-15T12:00:00.000Z".into()
                })),
        )
    };
    let builder = Builder {
        render: Arc::new(render),
        assembler: Arc::new(assembler),
        inputs: Arc::new(inputs),
        cancellation,
        drain: Arc::new(drain),
        timestamp: Arc::new(timestamp),
        phases: Arc::new(phases),
    };
    let common = (
        TransactionMock::output
            .each_call(matching!())
            .answers(&|_| Path::new("/repo/site")),
        TransactionMock::recovery_path
            .each_call(matching!())
            .answers(&|_| Path::new("/repo/.mokly-export-reservations/locks/site")),
    );
    let protection = events.clone();
    let staged = events.clone();
    let installed = events.clone();
    let abandoned = events;
    let protect = TransactionMock::protect
        .some_call(matching!(_))
        .answers_arc(Arc::new(move |_, paths| {
            record(&protection, "protect");
            assert_eq!(
                paths,
                vec![Path::new("/repo/specs/home.screen.html").to_owned()]
            );
            step(case, "protect")
        }));
    let stage = TransactionMock::open_stage
        .some_call(matching!(_))
        .answers_arc(Arc::new(move |_, cancellation| {
            record(&staged, "stage");
            step(case, "stage")?;
            open_stage(cancellation)
        }));
    let install = TransactionMock::install
        .some_call(matching!(_))
        .answers_arc(Arc::new(move |_, _| {
            record(&installed, "install");
            step(case, "install")
        }));
    let abandon = TransactionMock::abandon
        .some_call(matching!())
        .answers_arc(Arc::new(move |_| {
            record(&abandoned, "abandon");
            if case.abandon_fails {
                Err(Error::Unexpected {
                    path: "/retained".into(),
                })
            } else {
                Ok(())
            }
        }));
    let transaction = if installs {
        Unimock::new((common, protect, stage, install))
    } else if stages {
        Unimock::new((common, protect, stage, abandon))
    } else if protects {
        Unimock::new((common, protect, abandon))
    } else {
        Unimock::new((common, abandon))
    };
    (builder, transaction)
}
