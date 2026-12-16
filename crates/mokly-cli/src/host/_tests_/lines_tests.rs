//! Check output deduplication and the stream boundary after goodbye.

use mokly_link::wire::Branch;

use super::super::protocol_capture::Capture;
use super::{Lines, ServeState};

#[test]
fn host_lines_emit_distinct_state_and_end_at_goodbye() {
    let output = Capture::default();
    let main = Branch::new("main").unwrap();
    let lines = Lines::start(Box::new(output.clone()), Some(main.clone()));
    output.take();

    lines.serve(ServeState::Starting);
    lines.branch(Some(main.clone()));
    lines.branch(None);
    lines.branch(None);
    lines.goodbye();
    lines.goodbye();
    lines.branch(Some(main));
    lines.serve(ServeState::Ready {
        url: "http://127.0.0.1:43127".into(),
    });
    lines.answer("late", None);
    assert_eq!(
        output.take(),
        [
            "{\"type\":\"branch\",\"branch\":null}\n",
            "{\"type\":\"goodbye\"}\n",
        ],
    );
}

#[test]
fn host_lines_continue_after_a_failed_stdout_write() {
    let output = Capture::default();
    let lines = Lines::start(Box::new(output.clone()), None);
    output.take();
    output.fail_next_write();
    lines.answer("lost", None);
    lines.goodbye();
    assert_eq!(output.take(), ["{\"type\":\"goodbye\"}\n"]);
}
