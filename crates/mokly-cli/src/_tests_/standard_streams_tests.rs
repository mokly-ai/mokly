//! Check which inherited streams change flags and which fail with a warning.

use std::sync::{Arc, Mutex};

use rustix::fs::OFlags;
use rustix::io::Errno;
use unimock::{MockFn, Unimock, matching};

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

    let warnings = make_streams_blocking(&flags);

    assert_eq!(
        sets.lock().unwrap().as_slice(),
        [(StandardStream::Output, OFlags::APPEND | OFlags::WRONLY)],
    );
    assert!(warnings.is_empty());
}

#[test]
fn standard_streams_warn_then_continue_after_each_flag_error() {
    let flags = Unimock::new((
        StatusFlagsMock::get
            .next_call(matching!(StandardStream::Input))
            .returns(Err(Errno::PERM)),
        StatusFlagsMock::get
            .next_call(matching!(StandardStream::Output))
            .returns(Ok(OFlags::NONBLOCK)),
        StatusFlagsMock::set
            .next_call(matching!(StandardStream::Output, _))
            .returns(Err(Errno::IO)),
        StatusFlagsMock::get
            .next_call(matching!(StandardStream::Error))
            .returns(Ok(OFlags::WRONLY)),
    ));

    let warnings: Vec<_> = make_streams_blocking(&flags)
        .iter()
        .map(ToString::to_string)
        .collect();

    assert_eq!(
        warnings,
        [
            "! Mokly could not make standard input blocking: Operation not permitted (os error 1).\n",
            "! Mokly could not make standard output blocking: Input/output error (os error 5).\n",
        ],
    );
}
