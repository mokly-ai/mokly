//! Check which inherited streams change flags and which fail with a warning.

use std::sync::{Arc, Mutex};

use mokly_cli::redaction::SafeText;
use rustix::fs::OFlags;
use rustix::io::Errno;
use unimock::{MockFn, Unimock, matching};

use crate::terminal::TerminalMock;

use super::{StandardStream, StatusFlagsMock, make_streams_blocking};

#[test]
fn standard_streams_clear_nonblock_only_on_nonblocking_descriptors() {
    let sets = Arc::new(Mutex::new(Vec::new()));
    let writes = Arc::clone(&sets);
    let flags = Unimock::new((
        StatusFlagsMock::get
            .some_call(matching!(StandardStream::Input))
            .returns(Err(Errno::BADF)),
        StatusFlagsMock::get
            .some_call(matching!(StandardStream::Output))
            .returns(Ok(OFlags::NONBLOCK | OFlags::APPEND | OFlags::WRONLY)),
        StatusFlagsMock::get
            .some_call(matching!(StandardStream::Error))
            .returns(Ok(OFlags::WRONLY)),
        StatusFlagsMock::set
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, stream, flags| {
                writes.lock().unwrap().push((stream, flags));
                Ok(())
            })),
    ));

    make_streams_blocking(&flags, &Unimock::new(()));

    assert_eq!(
        sets.lock().unwrap().as_slice(),
        [(StandardStream::Output, OFlags::APPEND | OFlags::WRONLY)],
    );
}

#[test]
fn standard_streams_warn_then_continue_after_each_flag_error() {
    let warnings = Arc::new(Mutex::new(Vec::new()));
    let messages = Arc::clone(&warnings);
    let mock = Unimock::new((
        StatusFlagsMock::get
            .next_call(matching!(StandardStream::Input))
            .returns(Err(Errno::PERM)),
        TerminalMock::stderr
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, text: &SafeText| {
                messages.lock().unwrap().push(text.to_string());
            })),
        StatusFlagsMock::get
            .next_call(matching!(StandardStream::Output))
            .returns(Ok(OFlags::NONBLOCK)),
        StatusFlagsMock::set
            .next_call(matching!(StandardStream::Output, _))
            .returns(Err(Errno::IO)),
        TerminalMock::stderr
            .next_call(matching!(_))
            .answers_arc(Arc::new({
                let warnings = Arc::clone(&warnings);
                move |_, text: &SafeText| warnings.lock().unwrap().push(text.to_string())
            })),
        StatusFlagsMock::get
            .next_call(matching!(StandardStream::Error))
            .returns(Ok(OFlags::WRONLY)),
    ));

    make_streams_blocking(&mock, &mock);

    assert_eq!(
        warnings.lock().unwrap().as_slice(),
        [
            "! Mokly could not make standard input blocking: Operation not permitted (os error 1).\n",
            "! Mokly could not make standard output blocking: Input/output error (os error 5).\n",
        ],
    );
}
