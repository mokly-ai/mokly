//! Process THP policy and restoration of the host setting for child processes.
//!
//! The THP flag is process-wide state. A process-wide record lets the child hooks
//! distinguish a flag that Mokly set from a flag that it inherited. Only a flag
//! that Mokly set is cleared in a child. Other platforms need no change.

#[cfg(target_os = "linux")]
use std::os::unix::process::CommandExt;
use std::process::Command;
#[cfg(target_os = "linux")]
use std::sync::atomic::{AtomicBool, Ordering};

#[cfg(target_os = "linux")]
static TURNED_OFF_BY_MOKLY: AtomicBool = AtomicBool::new(false);

/// Turn off Linux THP and report whether this call changed the process flag.
///
/// Call this at process startup, before starting threads. An inherited flag stays
/// set. Other platforms return false.
pub fn turn_off_for_process() -> bool {
    #[cfg(target_os = "linux")]
    {
        // SAFETY: Both Linux operations take integer arguments and access only
        // the current process's THP state. Startup runs before any other threads.
        let changed = unsafe {
            libc::prctl(libc::PR_GET_THP_DISABLE, 0, 0, 0, 0) == 0
                && libc::prctl(libc::PR_SET_THP_DISABLE, 1, 0, 0, 0) == 0
        };
        TURNED_OFF_BY_MOKLY.store(changed, Ordering::Relaxed);
        changed
    }
    #[cfg(not(target_os = "linux"))]
    false
}

/// Restore the host THP setting in a child only when Mokly changed the flag.
///
/// No hook is added when the flag was inherited or on a platform other than Linux.
pub fn keep_host_setting(command: &mut Command) {
    #[cfg(target_os = "linux")]
    {
        if !TURNED_OFF_BY_MOKLY.load(Ordering::Relaxed) {
            return;
        }
        // SAFETY: The hook performs only an atomic load and a Linux prctl call.
        // It allocates nothing and takes no lock in the child before exec.
        unsafe {
            command.pre_exec(|| {
                reset_in_child();
                Ok(())
            });
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = command;
}

/// Clear Mokly's THP flag in a child with no allocation or lock before exec.
#[cfg(target_os = "linux")]
pub(crate) fn reset_in_child() {
    if TURNED_OFF_BY_MOKLY.load(Ordering::Relaxed) {
        // SAFETY: This Linux operation uses only integer arguments and changes
        // the child's THP flag. The call needs no allocation or lock after fork.
        let _ = unsafe { libc::prctl(libc::PR_SET_THP_DISABLE, 0, 0, 0, 0) };
    }
}
