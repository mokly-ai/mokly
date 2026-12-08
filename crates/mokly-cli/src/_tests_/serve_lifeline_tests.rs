//! The lifeline choice for each host value and kind of standard input, its warning lines,
//! and the read loop of its watch.

use std::ffi::OsStr;
#[cfg(unix)]
use std::sync::Arc;
#[cfg(unix)]
use std::sync::atomic::{AtomicUsize, Ordering};
#[cfg(unix)]
use std::time::Duration;

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
#[cfg(unix)]
use rustix::fs::FileType;
#[cfg(unix)]
use rustix::io::Errno;
#[cfg(unix)]
use tokio::sync::watch;
#[cfg(unix)]
use unimock::{MockFn, Unimock, matching};

use super::{Input, Lifeline, Warning, choose};
#[cfg(unix)]
use super::{LifelineStdinMock, start};

#[test]
fn chooses_the_lifeline_from_the_value_and_the_input() {
    for (value, input, expected) in [
        (None, Input::Pipe, Ok(Lifeline::Off)),
        (Some(""), Input::Pipe, Ok(Lifeline::Off)),
        (Some("stdin"), Input::Pipe, Ok(Lifeline::Stdin)),
        (Some("stdin"), Input::Other, Err(Warning::NoPipe)),
        (Some("STDIN"), Input::Pipe, Err(Warning::UnknownValue)),
        (Some("pipe"), Input::Other, Err(Warning::UnknownValue)),
        (None, Input::Unsupported, Ok(Lifeline::Off)),
        (Some(""), Input::Unsupported, Ok(Lifeline::Off)),
        (Some("stdin"), Input::Unsupported, Err(Warning::Unsupported)),
        (Some("pipe"), Input::Unsupported, Err(Warning::Unsupported)),
    ] {
        assert_eq!(
            choose(value.map(OsStr::new), input),
            expected,
            "MOKLY_LIFELINE {value:?} with {input:?} standard input"
        );
    }
}

#[cfg(unix)]
#[test]
fn only_a_pipe_or_a_socket_on_standard_input_carries_the_lifeline() {
    for (kind, expected) in [
        (FileType::Fifo, Ok(Lifeline::Stdin)),
        (FileType::Socket, Ok(Lifeline::Stdin)),
        (FileType::CharacterDevice, Err(Warning::NoPipe)),
        (FileType::RegularFile, Err(Warning::NoPipe)),
    ] {
        assert_eq!(
            choose(Some(OsStr::new("stdin")), Input::from(kind)),
            expected,
            "{kind:?} standard input"
        );
    }
}

#[test]
fn each_warning_uses_the_serve_warning_form() {
    let style = |mode| Style {
        mode,
        color: false,
        ascii: false,
        columns: 120,
    };
    for (warning, mode, expected) in [
        (
            Warning::UnknownValue,
            Mode::Plain,
            "[mokly/warning] MOKLY_LIFELINE must be stdin. Serve runs without a lifeline.\n",
        ),
        (
            Warning::NoPipe,
            Mode::Plain,
            "[mokly/warning] MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.\n",
        ),
        (
            Warning::Unsupported,
            Mode::Plain,
            "[mokly/warning] MOKLY_LIFELINE does not work on Windows. Serve runs without a lifeline.\n",
        ),
        (
            Warning::NoPipe,
            Mode::Rich,
            "  ! MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.\n",
        ),
    ] {
        assert_eq!(
            warning.line(&style(mode), &Redactor::default()),
            expected,
            "{warning:?} in {mode:?} mode"
        );
    }
}

#[cfg(unix)]
#[tokio::test]
async fn bytes_and_interruptions_keep_the_lifeline_until_end_of_file() {
    let reads = reads_until_stop(vec![Ok(3), Err(Errno::INTR), Ok(5), Ok(0)]).await;
    assert_eq!(
        reads, 4,
        "the watch must read past bytes and interruptions to the end"
    );
}

#[cfg(unix)]
#[tokio::test]
async fn a_failed_read_ends_the_lifeline_without_another_read() {
    let reads = reads_until_stop(vec![Ok(3), Err(Errno::IO), Ok(0)]).await;
    assert_eq!(reads, 2, "the watch must stop at the failed read");
}

/// Run the real watch over scripted reads, wait for its stop request, and count the reads.
/// Each read after the script fails, so a loop that misses an end still stops.
#[cfg(unix)]
async fn reads_until_stop(script: Vec<Result<usize, Errno>>) -> usize {
    let reads = Arc::new(AtomicUsize::new(0));
    let counted = reads.clone();
    let stdin = Unimock::new(
        LifelineStdinMock::read
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let read = counted.fetch_add(1, Ordering::SeqCst);
                script.get(read).copied().unwrap_or(Err(Errno::IO))
            })),
    );
    let (stop, mut stopped) = watch::channel(false);
    start(Lifeline::Stdin, Box::new(stdin.clone()), stop).unwrap();
    let requested = matches!(
        tokio::time::timeout(Duration::from_secs(10), stopped.wait_for(|stop| *stop)).await,
        Ok(Ok(_))
    );
    assert!(requested, "the watch must send the stop request");
    reads.load(Ordering::SeqCst)
}
