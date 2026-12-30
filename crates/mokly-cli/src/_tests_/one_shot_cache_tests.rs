//! Head-render cache notes wait for phase completion and never survive a failure.

use std::sync::{Arc, Mutex, mpsc};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_cli::build::BuildChanges;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::workers::{Clock, ClockMock};
use unimock::{MockFn, Unimock, matching};

use crate::terminal::TerminalMock;

use super::progress_support::Report;
use super::{Count, Lines, ProgressMode, State};

fn lines(mode: Mode) -> (Lines, Arc<Mutex<Vec<String>>>) {
    let written = Arc::new(Mutex::new(Vec::new()));
    let capture = written.clone();
    let state = Arc::new(Mutex::new(State::default()));
    let observed = state.clone();
    let clock: Arc<dyn Clock> = Arc::new(Unimock::new(
        ClockMock::now_ms.each_call(matching!()).returns(1_000_u64),
    ));
    let stdout = TerminalMock::stdout
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, text| {
            assert!(
                observed.try_lock().is_err(),
                "stdout must stay under the phase lock"
            );
            capture.lock().unwrap().push(text.to_string());
        }));
    let terminal = Arc::new(match mode {
        Mode::Plain => Unimock::new(stdout),
        Mode::Rich => Unimock::new((
            TerminalMock::columns.each_call(matching!()).returns(None),
            stdout,
        )),
    });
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
fn rendering_holds_the_cache_note_until_comparing_starts_even_in_plain_mode() {
    let (output, written) = lines(Mode::Plain);
    output.start(Phase::Rendering);
    output.note(&SafeText::from(fixed!("Mokly cache: /cache/repository\n")));
    assert_eq!(*written.lock().unwrap(), ["Rendering catalogue…\n"]);
    output.start(Phase::Comparing("base".into()));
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
fn warnings_of_a_failed_render_neither_release_the_cache_note_nor_settle_the_phase() {
    let report = Report::new(ProgressMode::Plain);
    report.lines.start(Phase::Rendering);
    report
        .lines
        .note(&SafeText::from(fixed!("Mokly cache: /cache/repository\n")));
    report.lines.warnings(&[Warning {
        code: "html-unused-props",
        subject: WarningSubject::Entry("home".into()),
        message: MessageText::from(fixed!("unused prop")),
    }]);
    assert_eq!(
        report.events(),
        [
            ("stdout", "Rendering catalogue…\n".into()),
            (
                "stderr",
                "[mokly/warning] entry \"home\": unused prop\n".into()
            ),
        ]
    );
    assert_eq!(
        report.lines.state.lock().unwrap().label,
        Some(Message::from(fixed!("Rendering catalogue")))
    );
}

#[test]
fn the_changes_report_releases_the_cache_note() {
    let report = Report::new(ProgressMode::Plain);
    report.lines.start(Phase::Rendering);
    report
        .lines
        .note(&SafeText::from(fixed!("Mokly cache: /cache/repository\n")));
    report.lines.changes(&BuildChanges::Unavailable {
        base_ref: "main".into(),
        base_commit: "a".repeat(40),
        reason: fixed!("base catalogue is invalid"),
        diagnostics: Vec::new(),
    });
    assert!(
        report
            .stdout()
            .starts_with("Rendering catalogue…\nMokly cache: /cache/repository\n"),
        "{}",
        report.stdout()
    );
}

#[test]
fn dropping_during_rendering_discards_the_held_cache_note() {
    let (output, written) = lines(Mode::Rich);
    output.start(Phase::Rendering);
    written.lock().unwrap().clear();
    output.note(&SafeText::from(fixed!("  cache /cache/repository\n")));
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
    output.note(&SafeText::from(fixed!("Mokly cache: /cache/repository\n")));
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
