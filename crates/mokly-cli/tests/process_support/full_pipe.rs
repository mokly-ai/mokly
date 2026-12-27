//! An output pipe without space, so that each write of a child to it blocks.

use std::io::{self, ErrorKind, PipeReader, PipeWriter, Write};

use rustix::fs::{OFlags, fcntl_getfl, fcntl_setfl};

/// Fill a pipe. The writer blocks for as long as the caller keeps the reader unread.
pub fn full_pipe() -> (PipeReader, PipeWriter) {
    let (reader, mut writer) = io::pipe().unwrap();
    let flags = fcntl_getfl(&writer).unwrap();
    fcntl_setfl(&writer, flags | OFlags::NONBLOCK).unwrap();
    for length in [4096, 1] {
        let bytes = vec![b'.'; length];
        let error = loop {
            if let Err(error) = writer.write(&bytes) {
                break error;
            }
        };
        assert_eq!(error.kind(), ErrorKind::WouldBlock);
    }
    fcntl_setfl(&writer, flags).unwrap();
    (reader, writer)
}
