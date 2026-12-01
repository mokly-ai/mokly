//! Output tails fold redraws and keep the final fifty lines.

use std::sync::Arc;

use mkc_store_interface::build_log::{BuildLogChunk, BuildLogWindow, BuildLogsMock};
use mkc_store_interface::build_state::{BuildFailure, BuildState, BuildStream};
use unimock::{MockFn, Unimock, matching};

use crate::build_check_summary::BuildCheckOutput;
use crate::build_check_worker::BuildCheckDelivery;
use crate::tests::build_fixtures::{build, locations, now, transactions};

#[test]
fn terminal_output_strips_escapes_and_keeps_the_last_fifty_lines() {
    let mut bytes = (0..55)
        .map(|index| format!("line {index}\n"))
        .collect::<String>()
        .into_bytes();
    bytes.extend_from_slice(
        b"\x1b[31mred\x1b[0m\r\n\x1b]8;;https://example.com\x07link\x1b]8;;\x1b\\\x00\x08\n",
    );
    let tail = output_tail(&[(BuildStream::Stderr, &bytes)]);
    assert_eq!(tail.lines().count(), 50);
    assert!(tail.starts_with("line 7\n"));
    assert!(tail.ends_with("red\nlink"));
    assert!(!tail.contains("https://example.com"));
}

#[test]
fn redraws_fold_before_the_tail_counts_lines() {
    let mut bytes = b"started\n".to_vec();
    bytes.extend_from_slice(&b"rendering\r".repeat(52));
    bytes.extend_from_slice(b"finished\n");
    assert_eq!(
        output_tail(&[(BuildStream::Stdout, &bytes)]),
        "started\nfinished"
    );
}

#[test]
fn redraw_in_the_next_chunk_replaces_the_open_line() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stdout, b"rendered 1 of 3\r"),
            (BuildStream::Stdout, b"rendered 2 of 3\n"),
        ]),
        "rendered 2 of 3"
    );
}

#[test]
fn crlf_inside_and_across_chunks_ends_one_line() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stdout, b"first draft\rfirst line\r"),
            (BuildStream::Stdout, b"\nsecond line\r\nthird line\n"),
        ]),
        "first line\nsecond line\nthird line"
    );
}

#[test]
fn other_stream_closes_the_pending_redraw_before_its_own_line() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stdout, b"rendered 1 of 3\r"),
            (BuildStream::Stderr, b"warning\n"),
            (BuildStream::Stdout, b"rendered 2 of 3\rrendered 3 of 3\n"),
        ]),
        "rendered 1 of 3\nwarning\nrendered 3 of 3"
    );
}

#[test]
fn trailing_carriage_returns_redraw_counts_without_erasing_a_warning() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stderr, b"warning: slow screen"),
            (BuildStream::Stdout, b"first count\r"),
            (BuildStream::Stdout, b"last count\r"),
        ]),
        "warning: slow screen\nlast count"
    );
}

#[test]
fn leading_carriage_returns_redraw_counts_without_erasing_a_warning() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stderr, b"warning: slow screen"),
            (BuildStream::Stdout, b"\rcount 1"),
            (BuildStream::Stdout, b"\rcount 2"),
        ]),
        "warning: slow screen\ncount 2"
    );
}

#[test]
fn system_output_ends_unfinished_stdout() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stdout, b"bun.lock"),
            (BuildStream::System, b"exit 0\n"),
        ]),
        "bun.lock\nexit 0"
    );
}

#[test]
fn escape_only_chunk_of_another_stream_keeps_a_redraw_open() {
    assert_eq!(
        output_tail(&[
            (BuildStream::Stdout, b"first count\r"),
            (BuildStream::Stderr, b"\x1b[31m\x1b[0m"),
            (BuildStream::Stdout, b"last count\r"),
        ]),
        "last count"
    );
}

#[test]
fn stopped_redraw_keeps_its_last_text() {
    assert_eq!(
        output_tail(&[(BuildStream::Stderr, b"first count\rlast count\r")]),
        "last count"
    );
}

fn output_tail(chunks: &[(BuildStream, &[u8])]) -> String {
    let mut build = build(BuildState::Failed);
    build.failure_cause = Some(BuildFailure::Exit);
    build.log_sequence = i64::try_from(chunks.len()).unwrap();
    let chunks = (1..)
        .zip(chunks)
        .map(|(sequence, &(stream, bytes))| BuildLogChunk {
            sequence,
            attempt: 1,
            step: None,
            stream,
            bytes: bytes.to_vec(),
            created_at: now(),
        })
        .collect();
    let queries = Unimock::new(
        BuildLogsMock::build_log
            .some_call(matching!(_, _, 0, 100))
            .returns(Ok(Some(BuildLogWindow {
                chunks,
                next_after: build.log_sequence,
                complete: true,
                head_sequence: 0,
                elided_bytes: 0,
            }))),
    );
    let worker = BuildCheckDelivery {
        transactions: transactions(queries),
        github: Arc::new(Unimock::new(())),
        publications: Arc::new(Unimock::new(())),
        runtime: Arc::new(Unimock::new(())),
        locations: locations(),
    };
    worker.output_tail(&build).unwrap()
}
