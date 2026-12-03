//! Debug probes for the effective mimalloc purge delay and the process THP flag.

use std::process::ExitCode;

use libmimalloc_sys::mi_option_get;

use crate::allocator::{MimallocPurgeDelay, PURGE_DELAY_OPTION, PurgeDelay};

use super::Faults;

/// Print the purge delay before and after the Changes policy when requested.
pub(crate) fn purge_delay() -> Option<ExitCode> {
    if !Faults::environment().has("allocator") {
        return None;
    }

    print_purge_delay("allocator-purge-delay");
    MimallocPurgeDelay.return_freed_memory_sooner();
    print_purge_delay("allocator-purge-delay-after-changes");
    Some(ExitCode::SUCCESS)
}

/// Print the process THP flag when requested.
#[cfg(target_os = "linux")]
pub(crate) fn transparent_huge_pages() -> Option<ExitCode> {
    if !Faults::environment().has("allocator-huge-pages") {
        return None;
    }

    // SAFETY: The Linux `PR_GET_THP_DISABLE` operation reads process-local state.
    let disabled = unsafe { libc::prctl(libc::PR_GET_THP_DISABLE, 0, 0, 0, 0) };
    println!("allocator-huge-pages-disabled {disabled}");
    Some(ExitCode::SUCCESS)
}

fn print_purge_delay(label: &str) {
    // SAFETY: The option index is valid and the probe runs before starting threads.
    let delay = unsafe { mi_option_get(PURGE_DELAY_OPTION) };
    println!("{label} {delay}");
}
