//! A child reads and writes each passed pipe at its number, also when the
//! parent holds the sources on the target numbers. This file holds one test,
//! because the test places descriptors on low numbers of its own process.
//!
//! The test takes each target number from the kernel: one
//! `fcntl(F_DUPFD_CLOEXEC, 3)` call puts a pipe end on the lowest free number
//! from 3, and the test then holds that number. A test process can hold a low
//! number that it did not open, such as a descriptor that its parent left
//! open, so a fixed number can be taken before the test starts, and a check
//! that a number is free can race with another open. In a process that holds
//! only its standard descriptors, the targets are 3 and 4, the numbers that
//! Mokly gives Chromium. The child is `bash`, which names a descriptor of more
//! than one digit, because the numbers can be higher in another process.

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
            let mut writer = File::from(lift(parent_writes.into(), 10));
            writer.write_all(b"hello\n").unwrap();
        }
        let parent_reads = lift(parent_reads.into(), 10);
        // Each child end moves above the low numbers, and then to the lowest
        // free number from 3, which the test then holds.
        let (reads, writes) = (lift(child_reads.into(), 10), lift(child_writes.into(), 10));
        let (reads, writes) = (lift(reads, 3), lift(writes, 3));
        let (reads_on, writes_on) = (reads.as_raw_fd(), writes.as_raw_fd());
        // The numbers that the child reads and writes, and each end with its
        // target.
        let (reads_at, writes_at, descriptors) = match sources {
            Sources::Above => {
                let floor = reads_on.max(writes_on) + 1;
                let ends = vec![
                    (lift(reads, floor), reads_on),
                    (lift(writes, floor), writes_on),
                ];
                (reads_on, writes_on, ends)
            }
            Sources::OnTargets => (
                reads_on,
                writes_on,
                vec![(reads, reads_on), (writes, writes_on)],
            ),
            Sources::Swapped => (
                writes_on,
                reads_on,
                vec![(reads, writes_on), (writes, reads_on)],
            ),
        };
        let mut child = {
            let script =
                format!(r#"read line <&{reads_at} && printf 'got %s\n' "$line" >&{writes_at}"#);
            let mut command = Command::new("bash");
            command
                .args(["-c", &script])
                .env_remove("BASH_ENV")
                .stdin(Stdio::null())
                .stdout(Stdio::null());
            pass_descriptors(&mut command, descriptors).unwrap();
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

/// Move a descriptor to the lowest free number from `floor`, with
/// close-on-exec set as on every descriptor that the standard library opens.
/// The kernel chooses the number and opens it in one step, so no other code
/// can take it in between.
fn lift(descriptor: OwnedFd, floor: RawFd) -> OwnedFd {
    // SAFETY: The descriptor is open and owned here, and F_DUPFD_CLOEXEC returns
    // a new descriptor that nothing else owns.
    let lifted = unsafe { libc::fcntl(descriptor.as_raw_fd(), libc::F_DUPFD_CLOEXEC, floor) };
    assert!(lifted >= floor, "{}", io::Error::last_os_error());
    // SAFETY: fcntl returned a new open descriptor that only this value owns.
    unsafe { OwnedFd::from_raw_fd(lifted) }
}
