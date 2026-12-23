//! Confirm that a kill ended its processes, and repeat it while one lives.
//!
//! macOS can accept a `SIGKILL` that follows a `SIGSTOP` of a process that
//! just started, and leave the process alive with the signal pending. An
//! immediate repeat has no effect, and a later one ends the process.

use std::io;
use std::time::Duration;

use crate::unix_process_table::{ProcessIdentity, ProcessTable};

use super::group::{GroupSignal, remember_result, signal_process};
use super::outcome::reused;

/// The pause before the first repeat. Each later pause is twice as long.
const FIRST_PAUSE: Duration = Duration::from_micros(100);

/// Maximum pauses for one kill. Together they last 1.6 seconds.
const MAX_PAUSES: u32 = 14;

/// The processes of a killed tree that still live.
#[derive(Debug, Default)]
#[expect(
    unreachable_pub,
    reason = "the generated mock of a crate-private trait names this type in a public interface"
)]
pub struct Survivors {
    /// Processes that need the signal again.
    pub(crate) living: Vec<ProcessIdentity>,
    /// The first read error of a living group member. Without its identity,
    /// no repeat can reach it safely.
    pub(crate) unreadable: Option<io::Error>,
}

impl Survivors {
    fn is_empty(&self) -> bool {
        self.living.is_empty() && self.unreadable.is_none()
    }
}

/// Wait until every process of a killed tree has ended or begun to exit, and
/// send `SIGKILL` again to each one that still lives after a pause.
/// Return an error when a process still lives after the last pause.
///
/// `owner` has the meaning that `send` gives it. `found` holds the signalled
/// descendants, also those outside the group.
pub(super) fn confirm_kill(
    group: &dyn GroupSignal,
    table: &dyn ProcessTable,
    pid: i32,
    owner: Option<ProcessIdentity>,
    found: &[ProcessIdentity],
) -> io::Result<()> {
    let mut survivors = read(group, table, pid, owner, found)?;
    let mut pause = FIRST_PAUSE;
    let mut refused = None;
    for _ in 0..MAX_PAUSES {
        if survivors.is_empty() {
            return Ok(());
        }
        group.pause(pause);
        pause *= 2;
        survivors = read(group, table, pid, owner, found)?;
        refused = None;
        for &identity in &survivors.living {
            remember_result(&mut refused, signal_process(table, identity, libc::SIGKILL));
        }
    }
    if survivors.is_empty() {
        return Ok(());
    }
    Err(refused.or(survivors.unreadable).unwrap_or_else(|| {
        io::Error::new(
            io::ErrorKind::TimedOut,
            "a process still runs after repeated kills",
        )
    }))
}

/// Read the survivors, without the members of a group whose number now belongs
/// to another process.
fn read(
    group: &dyn GroupSignal,
    table: &dyn ProcessTable,
    pid: i32,
    owner: Option<ProcessIdentity>,
    found: &[ProcessIdentity],
) -> io::Result<Survivors> {
    let mut survivors = group.survivors(pid, found)?;
    if !survivors.is_empty() && owner.is_some_and(|owner| reused(table, owner)) {
        survivors.living.retain(|identity| found.contains(identity));
        survivors.unreadable = None;
    }
    Ok(survivors)
}
