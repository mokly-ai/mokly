//! Head-render cache notes wait for phase completion and never survive a failure.

use std::sync::{Arc, Mutex, mpsc};

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;
use mokly_sidecar::workers::{Clock, ClockMock};
use unimock::{MockFn, Unimock, matching};

use crate::terminal::TerminalMock;

use super::{Count, Lines, ProgressMode, State};

fn lines(mode: Mode) -> (Lines, Arc<Mutex<Vec<String>>>) {
    let written = Arc::new(Mutex::new(Vec::new()));
    let capture = written.clone();
    let state = Arc::new(Mutex::new(State::default()));
    let observed = state.clone();
    let clock: Arc<dyn Clock> = Arc::new(Unimock::new(
        ClockMock::now_ms.each_call(matching!()).returns(1_000_u64),
    ));
    let terminal = Arc::new(Unimock::new(
        TerminalMock::stdout
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, text| {
                assert!(
                    observed.try_lock().is_err(),
                    "stdout must stay under the phase lock"
                );
                capture.lock().unwrap().push(text.to_owned());
            })),
    ));
    let (stop, _) = mpsc::channel();
    (
        Lines {
            clock,
            cwd: "/repo".into(),
            style: Style {
                mode,
                color: false,
                ascii: true,
                columns: 200,
            },
            redactor: Arc::new(Redactor::default()),
            terminal,
            state,
            stop,
            timer: Mutex::new(None),
            mode: ProgressMode::select(mode, true, None, false),
        },
        written,
    )
}

#[test]
fn configuration_writes_the_cache_note_immediately() {
    let (output, written) = lines(Mode::Plain);
    output.start(Phase::Configuration);
    output.note("Mokly cache: /cache/repository\n");
    assert_eq!(
        *written.lock().unwrap(),
        [
            "Loading configuration…\n",
            "Mokly cache: /cache/repository\n"
        ]
    );
}

#[test]
fn rendering_holds_the_cache_note_until_comparing_starts_even_in_plain_mode() {
    let (output, written) = lines(Mode::Plain);
    output.start(Phase::Rendering);
    output.note("Mokly cache: /cache/repository\n");
    assert_eq!(*written.lock().unwrap(), ["Rendering catalogue…\n"]);
    output.start(Phase::Comparing("base".into()));
    output.warnings(&[]);
    assert_eq!(
        written.lock().unwrap().join(""),
        concat!(
            "Rendering catalogue…\n",
            "Mokly cache: /cache/repository\n",
            "Rendering catalogue (0ms)\n",
            "Comparing with base…\n",
        )
    );
}

#[test]
fn empty_warnings_release_the_cache_note_once_without_settling_the_active_phase() {
    let (output, written) = lines(Mode::Rich);
    output.start(Phase::Rendering);
    written.lock().unwrap().clear();
    output.note("  cache /cache/repository\n");
    assert!(written.lock().unwrap().is_empty());
    output.warnings(&[]);
    output.warnings(&[]);
    assert_eq!(
        written.lock().unwrap().join(""),
        "\r\x1b[2K  cache /cache/repository\n"
    );
    assert_eq!(
        output.state.lock().unwrap().label.as_deref(),
        Some("Rendering catalogue")
    );
}

#[test]
fn dropping_during_rendering_discards_the_held_cache_note() {
    let (output, written) = lines(Mode::Rich);
    output.start(Phase::Rendering);
    written.lock().unwrap().clear();
    output.note("  cache /cache/repository\n");
    drop(output);
    assert_eq!(written.lock().unwrap().join(""), "\r\x1b[2K");
}

#[test]
fn render_counts_keep_the_latest_value_until_the_phase_or_step_changes() {
    let (output, written) = lines(Mode::Plain);
    output.start(Phase::Configuration);
    assert_eq!(output.state.lock().unwrap().count, None);
    output.start(Phase::Rendering);
    assert_eq!(output.state.lock().unwrap().count, None);
    output.render_count(RenderCount { done: 0, total: 3 });
    output.render_count(RenderCount { done: 2, total: 3 });
    assert_eq!(
        output.state.lock().unwrap().count,
        Some(Count::Render(RenderCount { done: 2, total: 3 })),
    );
    output.start(Phase::Comparing("base".into()));
    assert_eq!(output.state.lock().unwrap().count, None);
    output.step(Step::Rendering);
    output.render_count(RenderCount { done: 1, total: 2 });
    assert_eq!(
        output.state.lock().unwrap().count,
        Some(Count::Render(RenderCount { done: 1, total: 2 })),
    );
    output.step(Step::Comparing);
    assert_eq!(output.state.lock().unwrap().count, None);
    output.step(Step::Rendering);
    output.render_count(RenderCount { done: 2, total: 2 });
    output.clear();
    assert_eq!(output.state.lock().unwrap().count, None);
    output.note("Mokly cache: /cache/repository\n");
    assert_eq!(
        *written.lock().unwrap(),
        [
            "Loading configuration…\n",
            "Loading configuration (0ms)\n",
            "Rendering catalogue…\n",
            "Rendering catalogue (0ms)\n",
            "Comparing with base…\n",
            "Comparing with base · rendering base catalogue\n",
            "Comparing with base · finding changes\n",
            "Comparing with base · rendering base catalogue\n",
            "Mokly cache: /cache/repository\n",
        ]
    );
}
