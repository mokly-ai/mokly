//! Give a child process inherited descriptors at fixed numbers.
//!
//! A child that its parent drives over pipes, such as a browser with a
//! DevTools pipe, reads and writes each pipe at a fixed descriptor number.

use std::collections::BTreeSet;
use std::io;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd, RawFd};
use std::os::unix::process::CommandExt;
use std::process::Command;

/// Give the child of `command` each descriptor at its target number.
///
/// The function first moves each source to a number above every target, with
/// close-on-exec set, and closes the source. A hook then duplicates each moved
/// copy onto its target in the child before `exec`. So no duplication replaces
/// a source that a later one still reads, and a source that already holds its
/// target number still loses close-on-exec.
///
/// The command owns the moved copies. Drop the command directly after the
/// spawn, so that the parent closes its copies of the child's ends. Otherwise
/// the parent never reads the end of a pipe that the child writes.
///
/// A target that is negative, or that two descriptors share, is refused with
/// [`io::ErrorKind::InvalidInput`].
///
/// The standard library reports a failed `exec` through a pipe that it opens
/// at the spawn. When that pipe takes a target number, the hook replaces it in
/// the child, so a failed `exec` then shows as a child that exits at once.
pub fn pass_descriptors(
    command: &mut Command,
    descriptors: Vec<(OwnedFd, RawFd)>,
) -> io::Result<()> {
    let mut targets = BTreeSet::new();
    for (_, target) in &descriptors {
        if *target < 0 || !targets.insert(*target) {
            return Err(io::ErrorKind::InvalidInput.into());
        }
    }
    let Some(floor) = targets.last().and_then(|highest| highest.checked_add(1)) else {
        return Ok(());
    };
    let mut moved = Vec::with_capacity(descriptors.len());
    for (source, target) in descriptors {
        moved.push((duplicate_from(&source, floor)?, target));
    }
    // SAFETY: The hook runs in the child between fork and exec. It only reads
    // the list that exists before the fork and calls dup2, which is
    // async-signal-safe. It allocates nothing and takes no lock.
    unsafe {
        command.pre_exec(move || {
            for (source, target) in &moved {
                duplicate_onto(source, *target)?;
            }
            Ok(())
        });
    }
    Ok(())
}

/// Duplicate `source` onto the lowest free number from `floor`, with
/// close-on-exec set.
fn duplicate_from(source: &OwnedFd, floor: RawFd) -> io::Result<OwnedFd> {
    // SAFETY: The source is an open descriptor of this process. F_DUPFD_CLOEXEC
    // takes integer arguments and returns a new descriptor or -1.
    let duplicate = unsafe { libc::fcntl(source.as_raw_fd(), libc::F_DUPFD_CLOEXEC, floor) };
    if duplicate == -1 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: fcntl returned a new open descriptor that nothing else owns.
    Ok(unsafe { OwnedFd::from_raw_fd(duplicate) })
}

/// Duplicate `source` onto `target` in the child, which clears close-on-exec
/// on the target. A signal can interrupt the call, so it then runs again.
fn duplicate_onto(source: &OwnedFd, target: RawFd) -> io::Result<()> {
    loop {
        // SAFETY: Both arguments are descriptor numbers. dup2 replaces what the
        // child holds on the target, which is the purpose of the call.
        if unsafe { libc::dup2(source.as_raw_fd(), target) } != -1 {
            return Ok(());
        }
        let error = io::Error::last_os_error();
        if error.kind() != io::ErrorKind::Interrupted {
            return Err(error);
        }
    }
}
