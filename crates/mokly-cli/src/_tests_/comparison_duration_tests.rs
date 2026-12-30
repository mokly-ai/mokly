//! Completed comparison phases use injected time in both output modes.

use std::sync::{Arc, Mutex, mpsc};

use mokly_cli::build::BuildChanges;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_cli::static_build::{Phase, Phases};
use mokly_compare::comparison_steps::Step;
use mokly_compare::comparison_types::{ComparisonCounts, ComparisonResult};
use mokly_model::fixed;
use mokly_model::review::ReviewResultV8;
use mokly_model::snapshot::CatalogueChangeSnapshotV4;
use mokly_sidecar::workers::ClockMock;
use unimock::{MockFn, Unimock, matching};

use crate::terminal::TerminalMock;

fn ready() -> BuildChanges {
    ready_with(ComparisonCounts::default())
}

fn ready_with(counts: ComparisonCounts) -> BuildChanges {
    BuildChanges::Ready(Arc::new(ComparisonResult {
        resource_work: Default::default(),
        affected_lookups: 0,
        affected_complete: true,
        warnings: vec![],
        review: ReviewResultV8 {
            schema_version: 8,
            base_commit: "a".repeat(40),
            entries: vec![],
            affected: vec![],
            diagnostics: vec![],
        },
        snapshot: CatalogueChangeSnapshotV4 {
            schema_version: 4,
            base_ref: "base".into(),
            base_commit: "a".repeat(40),
            changed_entries: vec![],
            moved_entries: vec![],
            removed_entries: vec![],
        },
        entries: vec![],
        pairing: Default::default(),
        counts,
        before: Arc::new(Unimock::new(())),
        after: Arc::new(Unimock::new(())),
    }))
}

#[test]
fn ready_and_unavailable_comparisons_settle_once_with_their_measured_duration() {
    for mode in [Mode::Rich, Mode::Plain] {
        for (changes, rich, plain) in [
            (
                ready(),
                "  + Changes ready · 0 changes (3.2s)\n",
                "Changes ready · 0 changes (3.2s)\n",
            ),
            (
                ready_with(ComparisonCounts {
                    changes: 1,
                    moved: 1,
                    ignored_only: 2,
                }),
                "  + Changes ready · 1 change · 1 moved · 2 ignored-only (3.2s)\n",
                "Changes ready · 1 change · 1 moved · 2 ignored-only (3.2s)\n",
            ),
            (
                BuildChanges::Unavailable {
                    base_ref: "base".into(),
                    base_commit: "base".into(),
                    reason: fixed!("base validation failed"),
                    diagnostics: vec![],
                },
                "  ! Changes unavailable · base validation failed (3.2s)\n",
                "Changes unavailable · base validation failed (3.2s)\n",
            ),
        ] {
            let written = Arc::new(Mutex::new(Vec::new()));
            let capture = written.clone();
            let terminal = Unimock::new((
                TerminalMock::stdout
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, text| {
                        capture.lock().unwrap().push(text.to_string())
                    })),
                TerminalMock::stderr
                    .next_call(matching!((text) if text.is_empty()))
                    .returns(()),
            ));
            let clock = Unimock::new((
                ClockMock::now_ms.next_call(matching!()).returns(1_000_u64),
                ClockMock::now_ms.next_call(matching!()).returns(4_200_u64),
            ));
            let (stop, _) = mpsc::channel();
            let output = super::Lines {
                clock: Arc::new(clock),
                cwd: "/repo".into(),
                style: Style {
                    mode,
                    color: false,
                    ascii: true,
                    columns: 200,
                },
                redactor: Arc::new(Redactor::default()),
                terminal: Arc::new(terminal),
                state: Arc::new(Mutex::new(super::State::default())),
                stop,
                timer: Mutex::new(None),
                mode: super::ProgressMode::select(mode, false, None, false),
            };
            output.start(Phase::Comparing("base".into()));
            output.step(Step::Installing);
            output.changes(&changes);
            output.clear();
            let text = written.lock().unwrap().join("");
            if mode == Mode::Rich {
                assert_eq!(text, format!("  Comparing with base…\n{rich}"));
            } else {
                assert_eq!(
                    text,
                    format!(
                        "Comparing with base…\nComparing with base · installing base dependencies\n{plain}"
                    )
                );
            }
            let state = output.state.lock().unwrap();
            assert!(state.label.is_none() && state.started.is_none());
        }
    }
}

#[test]
fn animated_steps_relabel_the_comparison_and_never_reach_its_completion_line() {
    let written = Arc::new(Mutex::new(Vec::new()));
    let capture = written.clone();
    let (stop, _) = mpsc::channel();
    let output = super::Lines {
        clock: Arc::new(Unimock::new((
            ClockMock::now_ms.next_call(matching!()).returns(1_000_u64),
            ClockMock::now_ms.next_call(matching!()).returns(4_200_u64),
        ))),
        cwd: "/repo".into(),
        style: Style {
            mode: Mode::Rich,
            color: false,
            ascii: true,
            columns: 200,
        },
        redactor: Arc::new(Redactor::default()),
        terminal: Arc::new(Unimock::new((
            TerminalMock::columns.each_call(matching!()).returns(None),
            TerminalMock::stdout
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, text| {
                    capture.lock().unwrap().push(text.to_string())
                })),
            TerminalMock::stderr
                .next_call(matching!((text) if text.is_empty()))
                .returns(()),
        ))),
        state: Arc::new(Mutex::new(super::State::default())),
        stop,
        timer: Mutex::new(None),
        mode: super::ProgressMode::Spinner,
    };
    output.start(Phase::Comparing("origin/main".into()));
    output.step(Step::Reading);
    output.step(Step::Comparing);
    output.changes(&ready());
    output.step(Step::Rendering);
    assert_eq!(
        *written.lock().unwrap(),
        [
            "\r\x1b[2K",
            "\r\x1b[2K  | Comparing with origin/main",
            "\r\x1b[2K  | Comparing with origin/main · reading base catalogue",
            "\r\x1b[2K  | Comparing with origin/main · finding changes",
            "\r\x1b[2K",
            "  + Changes ready · 0 changes (3.2s)\n",
        ]
    );
}
