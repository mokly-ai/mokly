//! Linux `/proc` process-table adapter and pidfd signal boundary.

use std::fs;
use std::io;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd};
use std::path::PathBuf;

use super::{ProcessIdentity, ProcessTable};

/// Linux process-table implementation.
pub(crate) struct SystemTable;

impl ProcessTable for SystemTable {
    fn identity(&self, pid: i32) -> io::Result<Option<ProcessIdentity>> {
        match read_stat(pid) {
            Ok(stat) => Ok(Some(stat.identity)),
            Err(error) if gone(&error) => Ok(None),
            Err(error) => Err(error),
        }
    }

    fn children(&self, pid: i32) -> io::Result<Vec<ProcessIdentity>> {
        let mut missing_children_files = false;
        let task_dir = PathBuf::from(format!("/proc/{pid}/task"));
        let tasks = match fs::read_dir(&task_dir) {
            Ok(tasks) => tasks,
            Err(error) if gone(&error) => return Ok(Vec::new()),
            Err(error) => return Err(error),
        };
        let mut children = Vec::new();
        for entry in tasks {
            let entry = match entry {
                Ok(entry) => entry,
                Err(error) if gone(&error) => break,
                Err(error) => return Err(error),
            };
            let path = entry.path().join("children");
            match fs::read_to_string(path) {
                Ok(text) => {
                    for child in text.split_whitespace() {
                        let Ok(child) = child.parse::<i32>() else {
                            continue;
                        };
                        match read_stat(child) {
                            Ok(stat) if stat.parent == pid => children.push(stat.identity),
                            Ok(_) => {}
                            Err(error) if gone(&error) => {}
                            Err(error) => return Err(error),
                        }
                    }
                }
                Err(error) if error.raw_os_error() == Some(libc::ENOENT) => {
                    missing_children_files = true;
                }
                Err(error) if error.raw_os_error() == Some(libc::ESRCH) => {}
                Err(error) => return Err(error),
            }
        }
        if missing_children_files {
            return scan_children(pid);
        }
        children.sort_unstable_by_key(|identity| identity.pid);
        children.dedup();
        Ok(children)
    }

    fn signal(&self, identity: ProcessIdentity, signal: i32) -> io::Result<()> {
        match open_pidfd(identity.pid) {
            Ok(fd) => {
                if self.identity(identity.pid)? != Some(identity) {
                    return Ok(());
                }
                match pidfd_signal(&fd, signal) {
                    Err(error) if error.raw_os_error() == Some(libc::ENOSYS) => {
                        kill(self, identity, signal)
                    }
                    result => result,
                }
            }
            Err(error) if error.raw_os_error() == Some(libc::ENOSYS) => {
                kill(self, identity, signal)
            }
            Err(error) if gone(&error) || error.raw_os_error() == Some(libc::EINVAL) => Ok(()),
            Err(error) => Err(error),
        }
    }
}

#[derive(Clone, Copy)]
struct Stat {
    identity: ProcessIdentity,
    parent: i32,
}

fn read_stat(pid: i32) -> io::Result<Stat> {
    parse_stat(pid, &fs::read(format!("/proc/{pid}/stat"))?)
}

/// Parse the bytes of `/proc/{pid}/stat`. The process name in brackets can hold any
/// byte except zero, a `)` included, so only the fields after the last `)` are text.
fn parse_stat(pid: i32, stat: &[u8]) -> io::Result<Stat> {
    let Some(name_end) = stat.iter().rposition(|byte| *byte == b')') else {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Linux process stat has no closing name delimiter",
        ));
    };
    let Ok(fields) = str::from_utf8(&stat[name_end + 1..]) else {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Linux process stat has fields that are not text",
        ));
    };
    let fields = fields.split_whitespace().collect::<Vec<_>>();
    let Some(parent) = fields.get(1).and_then(|value| value.parse().ok()) else {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Linux process stat has no parent field",
        ));
    };
    let Some(start) = fields.get(19).and_then(|value| value.parse::<u64>().ok()) else {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Linux process stat has no start-time field",
        ));
    };
    Ok(Stat {
        identity: ProcessIdentity {
            pid,
            start: u128::from(start),
        },
        parent,
    })
}

fn scan_children(parent: i32) -> io::Result<Vec<ProcessIdentity>> {
    let mut children = Vec::new();
    let entries = fs::read_dir("/proc")?;
    for entry in entries {
        let entry = entry?;
        let Some(pid) = entry
            .file_name()
            .to_str()
            .and_then(|value| value.parse().ok())
        else {
            continue;
        };
        match read_stat(pid) {
            Ok(stat) if stat.parent == parent => children.push(stat.identity),
            Ok(_) => {}
            Err(error) if gone(&error) => {}
            Err(error) => return Err(error),
        }
    }
    children.sort_unstable_by_key(|identity| identity.pid);
    children.dedup();
    Ok(children)
}

/// Older kernels lack pidfds. Recheck the identity directly before `kill`.
fn kill(table: &dyn ProcessTable, identity: ProcessIdentity, signal: i32) -> io::Result<()> {
    if table.identity(identity.pid)? != Some(identity) {
        return Ok(());
    }
    // SAFETY: The positive PID was identity-checked immediately before this
    // call. kill reads no process memory.
    if unsafe { libc::kill(identity.pid, signal) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// Open before checking start time, so PID reuse cannot retarget the signal.
/// A PID whose process was reaped while the PID stays referenced gives EINVAL.
fn open_pidfd(pid: i32) -> io::Result<OwnedFd> {
    // SAFETY: pidfd_open receives a valid PID and zero flags. The returned
    // descriptor is owned only after the syscall reports a nonnegative value.
    let fd = unsafe { libc::syscall(libc::SYS_pidfd_open, pid, 0) };
    if fd < 0 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: The syscall returned a fresh descriptor owned by this function.
    Ok(unsafe { OwnedFd::from_raw_fd(fd as i32) })
}

fn pidfd_signal(fd: &OwnedFd, signal: i32) -> io::Result<()> {
    // SAFETY: The live pidfd identifies the process instance. A null siginfo
    // pointer and zero flags request the documented direct signal operation.
    let result = unsafe {
        libc::syscall(
            libc::SYS_pidfd_send_signal,
            fd.as_raw_fd(),
            signal,
            std::ptr::null::<libc::siginfo_t>(),
            0,
        )
    };
    if result == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

fn gone(error: &io::Error) -> bool {
    matches!(error.raw_os_error(), Some(libc::ESRCH | libc::ENOENT))
}

#[cfg(test)]
#[path = "_tests_/linux_tests.rs"]
mod linux_tests;
