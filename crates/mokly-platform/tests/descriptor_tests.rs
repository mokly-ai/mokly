//! A child reads and writes each passed pipe at its number, also when the
//! parent holds the sources on the target numbers. This file holds one test,
//! because the test places descriptors on low numbers of its own process.
//!
//! The targets of each case are the two lowest numbers from 3 to 9 that the
//! test process does not hold when the case starts: 3 and 4 in a process that
//! holds only its standard descriptors. A test process can start with a low
//! number that its parent left open. On macOS, the standard library makes a
//! pipe first and sets close-on-exec on it after, so a test runner that makes
//! a pipe on one thread while it spawns a test process on another thread can
//! pass that pipe on. So the targets are not fixed numbers.

#![cfg(unix)]

use std::fs::File;
use std::io::{self, Read, Write};
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd, RawFd};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use mokly_platform::descriptors::pass_descriptors;

/// The numbers that the parent holds the child's two ends on before the call.
#[derive(Clone, Copy, Debug)]
enum Sources {
    /// Numbers above both targets.
    Above,
    /// The read end and the write end, each on its own target.
    OnTargets,
    /// The read end and the write end, each on the other's target.
    Swapped,
}

#[test]
fn the_child_gets_each_pipe_at_its_number_from_any_source_number() {
    for sources in [Sources::Above, Sources::OnTargets, Sources::Swapped] {
        let (child_reads, parent_writes) = io::pipe().unwrap();
        let (parent_reads, child_writes) = io::pipe().unwrap();
        // The line waits in the pipe, so the child reads it whenever it starts.
        {
            let mut writer = File::from(lift(parent_writes.into()));
            writer.write_all(b"hello\n").unwrap();
        }
        let parent_reads = lift(parent_reads.into());
        let (child_reads, child_writes) = (lift(child_reads.into()), lift(child_writes.into()));
        let (reads, writes) = targets();
        let (child_reads, child_writes) =
            place(sources, (reads, writes), child_reads, child_writes);
        let mut child = {
            let script = format!(r#"read line <&{reads} && printf 'got %s\n' "$line" >&{writes}"#);
            let mut command = Command::new("sh");
            command
                .args(["-c", &script])
                .stdin(Stdio::null())
                .stdout(Stdio::null());
            pass_descriptors(
                &mut command,
                vec![(child_reads, reads), (child_writes, writes)],
            )
            .unwrap();
            command.spawn().unwrap()
        };
        let (sent, received) = mpsc::channel();
        thread::spawn(move || {
            let mut reader = File::from(parent_reads);
            let mut text = String::new();
            let _ = sent.send(reader.read_to_string(&mut text).map(|_| text));
        });
        // A copy of the child's write end in the parent would hold this read
        // open after the child exits.
        let answer = received
            .recv_timeout(Duration::from_secs(10))
            .unwrap_or_else(|_| panic!("{sources:?}: the parent still holds a write end"))
            .unwrap();
        assert_eq!(answer, "got hello\n", "{sources:?}");
        assert!(child.wait().unwrap().success(), "{sources:?}");
    }
}

/// The two lowest numbers from 3 to 9 that the test process does not hold.
/// The child's shell names each target with one digit.
fn targets() -> (RawFd, RawFd) {
    let mut free = (3..=9).filter(|number| is_free(*number));
    match (free.next(), free.next()) {
        (Some(reads), Some(writes)) => (reads, writes),
        _ => panic!("fewer than two of the descriptors 3 to 9 are free in the test process"),
    }
}

/// Put the child's ends on the numbers of the case, with close-on-exec set as
/// on every descriptor that the standard library opens. The ends start at 10
/// or above, so they are above both targets.
fn place(
    sources: Sources,
    (reads_at, writes_at): (RawFd, RawFd),
    reads: OwnedFd,
    writes: OwnedFd,
) -> (OwnedFd, OwnedFd) {
    match sources {
        Sources::Above => (reads, writes),
        Sources::OnTargets => (onto(reads, reads_at), onto(writes, writes_at)),
        Sources::Swapped => (onto(reads, writes_at), onto(writes, reads_at)),
    }
}

/// Move a descriptor to 10 or above, so that the low numbers stay free for the
/// targets.
fn lift(descriptor: OwnedFd) -> OwnedFd {
    // SAFETY: The descriptor is open and owned here, and F_DUPFD_CLOEXEC returns
    // a new descriptor that nothing else owns.
    let lifted = unsafe { libc::fcntl(descriptor.as_raw_fd(), libc::F_DUPFD_CLOEXEC, 10) };
    assert!(lifted >= 10, "{}", io::Error::last_os_error());
    // SAFETY: fcntl returned a new open descriptor that only this value owns.
    unsafe { OwnedFd::from_raw_fd(lifted) }
}

/// Move a descriptor onto a free number and keep close-on-exec set.
fn onto(descriptor: OwnedFd, number: RawFd) -> OwnedFd {
    assert!(
        is_free(number),
        "descriptor {number} must be free in the test process"
    );
    // SAFETY: The source is open and the target number is free, so dup2 takes
    // no descriptor that another owner holds. F_SETFD changes only its flags.
    let placed = unsafe {
        libc::dup2(descriptor.as_raw_fd(), number) == number
            && libc::fcntl(number, libc::F_SETFD, libc::FD_CLOEXEC) == 0
    };
    assert!(placed, "{}", io::Error::last_os_error());
    // SAFETY: dup2 opened the number for this value only.
    unsafe { OwnedFd::from_raw_fd(number) }
}

/// Whether the test process holds no descriptor on `number`.
fn is_free(number: RawFd) -> bool {
    // SAFETY: F_GETFD only reads the flags of the number.
    let flags = unsafe { libc::fcntl(number, libc::F_GETFD) };
    flags == -1
}
