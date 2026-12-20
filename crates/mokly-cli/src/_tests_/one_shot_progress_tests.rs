//! Plain count schedules and rich frames use the same phase wording.

use std::sync::Arc;

use mokly_cli::build::BuildChanges;
use mokly_cli::output::Mode;
use mokly_cli::redaction::Redactor;
use mokly_cli::static_build::{Phase, Phases, RenderCount};
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;
use mokly_publish::accounting::Progress;
use mokly_publish::runtime::Reporter;

use super::ProgressMode;
use super::progress_support::Report;

#[test]
fn plain_render_counts_wait_ten_seconds_and_report_only_changes() {
    let report = Report::new(ProgressMode::Plain);
    report.lines.start(Phase::Rendering);
    report.tick(20_000);
    assert_eq!(report.stdout(), "Rendering catalogue…\n");
    report.lines.render_count(RenderCount { done: 0, total: 3 });
    report.time(22_000);
    report.lines.render_count(RenderCount { done: 1, total: 3 });
    report.tick(29_999);
    assert_eq!(report.stdout(), "Rendering catalogue…\n");
    report.tick(30_000);
    assert_eq!(
        report.stdout(),
        "Rendering catalogue…\nRendering catalogue · 1 of 3 documents\n"
    );

    report.time(31_000);
    report.lines.render_count(RenderCount { done: 2, total: 3 });
    report.tick(39_999);
    assert_eq!(
        report.stdout(),
        "Rendering catalogue…\nRendering catalogue · 1 of 3 documents\n"
    );
    report.tick(40_000);
    report.tick(50_000);
    assert_eq!(
        report.stdout(),
        concat!(
            "Rendering catalogue…\n",
            "Rendering catalogue · 1 of 3 documents\n",
            "Rendering catalogue · 2 of 3 documents\n",
        )
    );
}

#[test]
fn plain_upload_counts_use_each_plan_round_and_empty_rounds_stay_quiet() {
    let report = Report::new(ProgressMode::Plain);
    report.lines.start(Phase::PreparingUpload);
    report.time(200);
    report.lines.start(Phase::Uploading);
    report.time(500);
    report.lines.round(0);
    report.time(5_000);
    report.lines.progress(&Progress {
        round: 0,
        completed: 0,
        total: 1,
        size: 312,
    });
    report.tick(10_499);
    let start = "Preparing upload…\nPreparing upload (200ms)\nUploading catalogue…\n";
    assert_eq!(report.stdout(), start);
    report.tick(10_500);
    assert_eq!(
        report.stdout(),
        format!("{start}Uploading 0 of 1 file · 312 B\n")
    );

    report.time(11_000);
    report.lines.progress(&Progress {
        round: 0,
        completed: 1,
        total: 1,
        size: 312,
    });
    report.tick(20_500);
    report.time(20_700);
    report.lines.round(1);
    report.tick(25_000);
    let rounds = format!("{start}Uploading 0 of 1 file · 312 B\nUploading 1 of 1 file · 312 B\n");
    assert_eq!(report.stdout(), rounds);
    report.lines.progress(&Progress {
        round: 1,
        completed: 2,
        total: 4,
        size: 4_198,
    });
    report.tick(30_699);
    assert_eq!(report.stdout(), rounds);
    report.tick(30_700);
    assert_eq!(
        report.stdout(),
        format!("{rounds}Uploading 2 of 4 files · 4.1 KiB\n")
    );
}

#[test]
fn plain_phase_lines_keep_mokly_words_for_a_short_secret_and_redact_the_base() {
    let mut report = Report::new(ProgressMode::Plain);
    report.lines.redactor = Arc::new(Redactor::default().with_secret(Some("e")));
    report.lines.start(Phase::Rendering);
    report.lines.start(Phase::Comparing("release".into()));
    report.lines.start(Phase::Writing);
    assert_eq!(
        report.stdout(),
        concat!(
            "Rendering catalogue…\n",
            "Rendering catalogue (0ms)\n",
            "Comparing with r[redacted]l[redacted]as[redacted]…\n",
            "Comparing with r[redacted]l[redacted]as[redacted] (0ms)\n",
            "Writing static output…\n",
        )
    );
}

#[test]
fn rich_base_count_fits_eighty_columns_and_stays_off_the_completion_line() {
    let report = Report::new(ProgressMode::Spinner);
    report.lines.start(Phase::Comparing("origin/main".into()));
    report.lines.step(Step::Rendering);
    report.lines.render_count(RenderCount {
        done: 2_050_000,
        total: 10_870_000,
    });
    report.tick(80);
    report.lines.step(Step::Comparing);
    report.lines.changes(&BuildChanges::Unavailable {
        base_ref: "origin/main".into(),
        base_commit: "base".into(),
        reason: fixed!("base validation failed"),
        diagnostics: vec![],
    });
    assert_eq!(
        report.stdout(),
        concat!(
            "\r\x1b[2K",
            "\r\x1b[2K  ⠋ Comparing with origin/main",
            "\r\x1b[2K  ⠋ Comparing with origin/main · rendering base catalogue",
            "\r\x1b[2K  ⠙ Comparing with origin/main · rendering base catalogue · 2050000 of 10870000…",
            "\r\x1b[2K  ⠙ Comparing with origin/main · finding changes",
            "\r\x1b[2K",
            "  ! Changes unavailable · base validation failed (80ms)\n",
        )
    );
}

#[test]
fn forced_rich_pipe_keeps_start_and_end_lines_without_counts() {
    let report = Report::new(ProgressMode::select(
        Mode::Rich,
        false,
        Some("redraw"),
        false,
    ));
    report.lines.start(Phase::Rendering);
    report.lines.render_count(RenderCount { done: 9, total: 9 });
    report.tick(20_000);
    report.lines.start(Phase::Writing);
    report.lines.clear();
    assert_eq!(
        report.stdout(),
        "  Rendering catalogue…\n  ✔ Rendering catalogue (20.0s)\n  Writing static output…\n"
    );
}
