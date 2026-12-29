//! Plain redraw frames share stdout's open line with every stderr writer.

use mokly_cli::build::BuildChanges;
use mokly_cli::output::Mode;
use mokly_cli::redaction::{Message, SafeText};
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;

use super::ProgressMode;
use super::progress_support::Report;

#[test]
fn redraw_base_counts_wait_three_seconds_and_share_the_step_line() {
    let report = Report::new(ProgressMode::Redraw);
    report.lines.start(Phase::Comparing("origin/main".into()));
    report.lines.step(Step::Reading);
    report.lines.step(Step::Rendering);
    let start = concat!(
        "Comparing with origin/main…\r",
        "Comparing with origin/main · reading base catalogue\r",
        "Comparing with origin/main · rendering base catalogue\r",
    );
    report.tick(3_000);
    assert_eq!(report.stdout(), start);
    report.lines.render_count(RenderCount { done: 0, total: 1 });
    report.tick(5_999);
    assert_eq!(report.stdout(), start);
    report.tick(6_000);
    report.lines.render_count(RenderCount { done: 1, total: 1 });
    report.tick(8_999);
    assert_eq!(
        report.stdout(),
        format!("{start}Comparing with origin/main · rendering base catalogue · 0 of 1 document\r")
    );
    report.tick(9_000);
    report.tick(12_000);
    report.lines.step(Step::Comparing);
    report.lines.changes(&BuildChanges::Unavailable {
        base_ref: "origin/main".into(),
        base_commit: "base".into(),
        reason: fixed!("base validation failed"),
        diagnostics: vec![],
    });
    assert_eq!(
        report.stdout(),
        format!(
            "{start}{}",
            concat!(
                "Comparing with origin/main · rendering base catalogue · 0 of 1 document\r",
                "Comparing with origin/main · rendering base catalogue · 1 of 1 document\r",
                "Comparing with origin/main · finding changes\r",
                "Changes unavailable · base validation failed (12.0s)\n",
            )
        )
    );
}

#[test]
fn redraw_closes_each_open_frame_before_stderr_and_leaves_errors_last() {
    let report = Report::new(ProgressMode::Redraw);
    report.lines.start(Phase::Configuration);
    report.lines.terminal.stderr(&SafeText::from(fixed!("")));
    report
        .lines
        .terminal
        .stderr(&SafeText::from(fixed!("[mokly:timing] sample\n")));
    report.time(10);
    report.lines.start(Phase::Rendering);
    report
        .lines
        .diagnostic(&Message::new().input("sidecar detail"));
    report
        .lines
        .terminal
        .stderr(&SafeText::from(fixed!("second detail\n")));
    report.lines.render_count(RenderCount { done: 0, total: 2 });
    report.tick(3_010);
    report.lines.clear();
    report.lines.terminal.stderr(&SafeText::from(fixed!(
        "[mokly/build-invalid] build cancelled\n"
    )));
    report.tick(100_000);
    let events = report.events();
    let stream: Vec<_> = events
        .iter()
        .map(|(stream, text)| (*stream, text.as_str()))
        .collect();
    assert_eq!(
        stream,
        [
            ("stdout", "Loading configuration…\r"),
            ("stdout", "\n"),
            ("stderr", "[mokly:timing] sample\n"),
            ("stdout", "Loading configuration (10ms)\n"),
            ("stdout", "Rendering catalogue…\r"),
            ("stdout", "\n"),
            ("stderr", "sidecar detail\n"),
            ("stderr", "second detail\n"),
            ("stdout", "Rendering catalogue · 0 of 2 documents\r"),
            ("stdout", "\n"),
            ("stderr", "[mokly/build-invalid] build cancelled\n"),
        ]
    );
}

#[test]
fn redraw_on_a_terminal_erases_each_replaced_row_and_keeps_an_open_line_on_one_row() {
    let report = Report::on_stdout(ProgressMode::Redraw, Some(40));
    report.lines.start(Phase::Comparing("origin/main".into()));
    report.lines.step(Step::Rendering);
    report.lines.step(Step::Comparing);
    report.lines.changes(&BuildChanges::Unavailable {
        base_ref: "origin/main".into(),
        base_commit: "base".into(),
        reason: fixed!("base validation failed"),
        diagnostics: vec![],
    });
    report.lines.start(Phase::Rendering);
    report
        .lines
        .terminal
        .stderr(&SafeText::from(fixed!("sidecar detail\n")));
    report.lines.start(Phase::Writing);
    let events = report.events();
    let stream: Vec<_> = events
        .iter()
        .map(|(stream, text)| (*stream, text.as_str()))
        .collect();
    assert_eq!(
        stream,
        [
            ("stdout", "Comparing with origin/main…\r"),
            (
                "stdout",
                "\x1b[2KComparing with origin/main · rendering …\r"
            ),
            (
                "stdout",
                "\x1b[2KComparing with origin/main · finding ch…\r"
            ),
            (
                "stdout",
                "\x1b[2KChanges unavailable · base validation failed (0ms)\n"
            ),
            ("stdout", "Rendering catalogue…\r"),
            ("stdout", "\n"),
            ("stderr", "sidecar detail\n"),
            ("stdout", "Rendering catalogue (0ms)\n"),
            ("stdout", "Writing static output…\r"),
        ]
    );
}

#[test]
fn each_progress_row_follows_the_width_that_the_terminal_has_at_its_write() {
    for (mode, rows) in [
        (
            ProgressMode::Redraw,
            [
                "Rendering catalogue…\r",
                "\x1b[2K\x1b[JRendering catalogue · r…\r",
                "\x1b[2K\x1b[J…\r",
                "\x1b[2KRendering catalogue · finding changes\r",
                "\x1b[2K\x1b[JRendering catalogue · reading base catalogue\r",
            ],
        ),
        (
            ProgressMode::Spinner,
            [
                "\r\x1b[2K  ⠋ Rendering catalogue",
                "\r\x1b[2K  ⠋ Rendering catalogue…",
                "\r\x1b[2K…",
                "\r\x1b[2K  ⠋ Rendering catalogue · finding changes",
                "\r\x1b[2K  ⠋ Rendering catalogue · reading base catalogue",
            ],
        ),
    ] {
        let report = Report::on_stdout(mode, Some(80));
        report.lines.start(Phase::Rendering);
        for (columns, step) in [
            (Some(24), Step::Reading),
            (Some(1), Step::Comparing),
            (Some(100), Step::Comparing),
            (None, Step::Reading),
        ] {
            report.resize(columns);
            report.lines.step(step);
        }
        let events = report.events();
        let written: Vec<_> = events
            .iter()
            .map(|(_, text)| text.as_str())
            .filter(|text| *text != "\r\x1b[2K")
            .collect();
        assert_eq!(written, rows, "{mode:?}");
    }
}

#[test]
fn a_diagnostic_starts_below_an_open_row_that_a_narrower_terminal_wrapped() {
    let report = Report::on_stdout(ProgressMode::Redraw, Some(80));
    report.lines.start(Phase::Rendering);
    report.resize(Some(10));
    report.lines.diagnostic(&Message::new().input("detail"));
    let events = report.events();
    let written: Vec<_> = events.iter().map(|(_, text)| text.as_str()).collect();
    assert_eq!(written, ["Rendering catalogue…\r", "\n\x1b[J", "detail\n"]);
}

#[test]
fn redraw_selection_requires_the_exact_value_in_plain_mode() {
    for (mode, tty, setting, expected) in [
        (Mode::Plain, true, None, ProgressMode::Plain),
        (Mode::Plain, false, Some("Redraw"), ProgressMode::Plain),
        (Mode::Plain, false, Some("redraw"), ProgressMode::Redraw),
        (Mode::Rich, true, Some("redraw"), ProgressMode::Spinner),
        (Mode::Rich, false, Some("redraw"), ProgressMode::RichPipe),
    ] {
        assert_eq!(ProgressMode::select(mode, tty, setting, false), expected);
    }
}

#[test]
fn debug_timings_select_plain_progress_when_redraw_is_requested() {
    assert_eq!(
        ProgressMode::select(Mode::Plain, false, Some("redraw"), true),
        ProgressMode::Plain
    );
}
