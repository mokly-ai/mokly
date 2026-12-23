//! Read the members of a process group after macOS refuses a group signal, and
//! the processes that a delivered kill left alive.

use std::io;

use crate::unix_process_table::ProcessIdentity;
use crate::unix_process_tree::GroupOutcome;
#[cfg(target_os = "macos")]
use crate::unix_process_tree::Survivors;

#[cfg(target_os = "macos")]
mod system;
#[cfg(target_os = "macos")]
pub(super) use system::SystemMembers;

/// The state of one member of a process group.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[expect(
    unreachable_pub,
    reason = "the generated mock of a crate-private trait names this type in a public interface"
)]
pub enum Member {
    /// A missing PID, a zombie, or a process of another group.
    Gone,
    /// A process that has begun to exit and needs no signal.
    Exiting,
    /// A process that still needs the signal, with the identity of the
    /// same read that showed its membership.
    Live(ProcessIdentity),
}

#[cfg_attr(test, unimock::unimock(api = MembersMock))]
/// Process membership boundary used after a refused group signal and a kill.
pub(super) trait Members {
    /// Return the number of PIDs written, not a byte count.
    fn list(&self, pgid: i32, pids: &mut [i32]) -> io::Result<usize>;
    /// Read the state of one listed member of the group.
    fn state(&self, pgid: i32, pid: i32) -> io::Result<Member>;
}

/// What a refused group signal leaves behind.
#[derive(Debug, Eq, PartialEq)]
pub(super) enum Refusal {
    /// No member remains, so the group is gone.
    Stopped,
    /// Members remain. These live members still need the signal.
    Pending(Vec<ProcessIdentity>),
}

/// Read a refused group only after a complete, readable enumeration.
/// Return `None` when a list or a state cannot be read.
pub(super) fn refusal(members: &dyn Members, pgid: i32) -> Option<Refusal> {
    let mut present = false;
    let mut live = Vec::new();
    for pid in pids(members, pgid).ok()? {
        match members.state(pgid, pid).ok()? {
            Member::Gone => {}
            Member::Exiting => present = true,
            Member::Live(identity) => live.push(identity),
        }
    }
    if !present && live.is_empty() {
        return Some(Refusal::Stopped);
    }
    Some(Refusal::Pending(live))
}

/// Read the PID of every member in one complete enumeration.
fn pids(members: &dyn Members, pgid: i32) -> io::Result<Vec<i32>> {
    let mut pids = vec![0; 256];
    loop {
        let count = members.list(pgid, &mut pids)?;
        if count < pids.len() {
            pids.truncate(count);
            return Ok(pids);
        }
        let Some(capacity) = pids.len().checked_mul(2) else {
            return Err(io::ErrorKind::OutOfMemory.into());
        };
        pids.resize(capacity, 0);
    }
}

/// Read the group members and the `found` processes that still live. A member
/// without a readable identity does not hide the others. A `found` process had
/// one, so an unreadable PID now names another process, or its own signal has
/// already returned the error.
#[cfg(target_os = "macos")]
pub(super) fn survivors(pgid: i32, found: &[ProcessIdentity]) -> io::Result<Survivors> {
    let mut survivors = Survivors::default();
    for pid in pids(&SystemMembers, pgid)? {
        match SystemMembers.state(pgid, pid) {
            Ok(Member::Live(identity)) => survivors.living.push(identity),
            Ok(Member::Gone | Member::Exiting) => {}
            Err(_) if system::ended(pid) => {}
            Err(source) => {
                survivors.unreadable.get_or_insert(source);
            }
        }
    }
    for &identity in found {
        if !survivors.living.contains(&identity) && system::lives(identity) {
            survivors.living.push(identity);
        }
    }
    Ok(survivors)
}

/// Classify a failed group signal. macOS answers EPERM when it could signal
/// no member, also when each member is only exiting or still in a fork.
pub(super) fn classify(
    members: &dyn Members,
    source: io::Error,
    pgid: i32,
) -> io::Result<GroupOutcome> {
    if source.raw_os_error() == Some(libc::ESRCH) {
        return Ok(GroupOutcome::Gone);
    }
    if source.raw_os_error() == Some(libc::EPERM) {
        match refusal(members, pgid) {
            Some(Refusal::Stopped) => return Ok(GroupOutcome::Gone),
            Some(Refusal::Pending(live)) => return Ok(GroupOutcome::Refused(live)),
            None => {}
        }
    }
    Err(source)
}

#[cfg(test)]
#[path = "_tests_/unix_group_members_tests.rs"]
mod unix_group_members_tests;
