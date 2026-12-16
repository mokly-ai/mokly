//! Find a checkout's processes in `/proc`, and watch processes through pidfds.

use std::cell::Cell;
use std::fs;
use std::os::fd::OwnedFd;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::time::Duration;

use futures_util::future::join_all;
use rustix::io;
use rustix::process::{Pid, PidfdFlags, Signal, pidfd_open, pidfd_send_signal};
use tokio::io::unix::AsyncFd;

/// A child that has forked but has yet to execute still has its parent's arguments.
pub(super) fn is_child_of(directory: &Path, parent: u32) -> bool {
    fs::read_to_string(directory.join("status")).is_ok_and(|status| {
        status.lines().any(|line| {
            line.strip_prefix("PPid:")
                .and_then(|pid| pid.trim().parse::<u32>().ok())
                == Some(parent)
        })
    })
}

/// Return the `/proc` folder of each process whose arguments name the checkout's configuration.
pub(super) fn matching_processes(root: &Path) -> Vec<PathBuf> {
    let config = root.canonicalize().unwrap().join("mokly.config.json");
    fs::read_dir("/proc")
        .unwrap()
        .flatten()
        .filter(|entry| entry.file_name().as_bytes().iter().all(u8::is_ascii_digit))
        .map(|entry| entry.path())
        .filter(|directory| {
            fs::read(directory.join("cmdline"))
                .ok()
                .is_some_and(|args| {
                    args.split(|byte| *byte == 0)
                        .any(|arg| arg == config.as_os_str().as_bytes())
                })
        })
        .collect()
}

/// Processes that must end, each held by a pidfd, so a reused PID never takes its place.
/// Dropping the set kills each process that still runs, so a failed test leaks none.
#[derive(Default)]
pub(super) struct Watched(Vec<(String, AsyncFd<OwnedFd>)>);

impl Watched {
    /// Watch a process that runs now, and fail when it does not run.
    pub(super) fn add(&mut self, name: &str, pid: u32) {
        let label = format!("{name} {pid}");
        let raw = Pid::from_raw(i32::try_from(pid).unwrap()).unwrap();
        let descriptor = pidfd_open(raw, PidfdFlags::empty())
            .unwrap_or_else(|error| panic!("open a pidfd for {label}: {error}"));
        // SAFETY: The AsyncFd owns the pidfd until it drops. Nothing closes or
        // replaces the descriptor before then, so it stays open, refers to the
        // same process, and `as_raw_fd` always returns the same number.
        let descriptor = unsafe { AsyncFd::register(descriptor) }.unwrap();
        self.0.push((label, descriptor));
        assert!(runs(pid), "{name} {pid} must run before connect ends");
    }

    /// Send SIGKILL through the pidfds and return the first error, if any.
    pub(super) fn kill(&self) -> io::Result<()> {
        let mut result = Ok(());
        for (_, descriptor) in &self.0 {
            result = result.and(pidfd_send_signal(descriptor.get_ref(), Signal::KILL));
        }
        result
    }

    /// Wait until each process has ended, and return the processes that still run at the limit.
    pub(super) async fn survivors(&self, limit: Duration) -> Vec<String> {
        let ended: Vec<_> = self.0.iter().map(|_| Cell::new(false)).collect();
        let waits = self
            .0
            .iter()
            .zip(&ended)
            .map(|((_, descriptor), ended)| async move {
                if descriptor.readable().await.is_ok() {
                    ended.set(true);
                }
            });
        let _ = tokio::time::timeout(limit, join_all(waits)).await;
        self.0
            .iter()
            .zip(&ended)
            .filter(|(_, ended)| !ended.get())
            .map(|((label, _), _)| label.clone())
            .collect()
    }
}

impl Drop for Watched {
    fn drop(&mut self) {
        let _ = self.kill();
    }
}

/// Whether the process runs: it exists and is not a zombie.
fn runs(pid: u32) -> bool {
    fs::read_to_string(format!("/proc/{pid}/stat")).is_ok_and(|status| {
        status
            .rsplit_once(") ")
            .is_some_and(|(_, fields)| !fields.starts_with(['Z', 'X']))
    })
}
