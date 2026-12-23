//! Darwin libproc adapter. A member's state comes from the same process
//! record reader as the process table, so its identity matches the walk.

use std::io;
use std::mem::{MaybeUninit, size_of, size_of_val};

use crate::unix_process_table::{ProcessIdentity, bsd_identity, bsd_info};

use super::{Member, Members};

/// `PROC_FLAG_INEXIT` of `<sys/proc_info.h>`: the process has begun to exit.
const PROC_FLAG_INEXIT: u32 = 4;

/// Darwin process table queries, including members reaped during inspection.
pub(crate) struct SystemMembers;

impl Members for SystemMembers {
    fn list(&self, pgid: i32, pids: &mut [i32]) -> io::Result<usize> {
        let Ok(size) = i32::try_from(size_of_val(pids)) else {
            return Err(io::ErrorKind::InvalidInput.into());
        };
        // SAFETY: errno is thread-local. The mutable slice holds size bytes.
        // proc_listpgrppids returns a PID count, unlike proc_listpids.
        let count = unsafe {
            *libc::__error() = 0;
            libc::proc_listpgrppids(pgid, pids.as_mut_ptr().cast(), size)
        };
        if count < 0 || (count == 0 && io::Error::last_os_error().raw_os_error() != Some(0)) {
            return Err(io::Error::last_os_error());
        }
        Ok(count as usize)
    }

    fn state(&self, pgid: i32, pid: i32) -> io::Result<Member> {
        let info = match bsd_info(pid) {
            Ok(info) => info,
            Err(error) if error.raw_os_error() == Some(libc::ESRCH) => return Ok(Member::Gone),
            Err(error) => return Err(error),
        };
        Ok(if info.pbi_pgid == pgid as u32 {
            classify(pid, &info)
        } else {
            Member::Gone
        })
    }
}

/// True while this process instance is readable and has not begun to exit.
pub(super) fn lives(identity: ProcessIdentity) -> bool {
    bsd_info(identity.pid).is_ok_and(|info| classify(identity.pid, &info) == Member::Live(identity))
}

/// True when the PID names no process that still lives. macOS refuses the full
/// record of a process with another effective user, such as a setuid program.
/// It gives this short record, which has no start time, for every process.
pub(super) fn ended(pid: i32) -> bool {
    let mut info = MaybeUninit::<libc::proc_bsdshortinfo>::uninit();
    let expected = size_of::<libc::proc_bsdshortinfo>() as i32;
    // SAFETY: errno is thread-local. libproc receives a correctly aligned
    // buffer of the exact size. The nonzero argument includes zombies.
    let bytes = unsafe {
        *libc::__error() = 0;
        libc::proc_pidinfo(
            pid,
            libc::PROC_PIDT_SHORTBSDINFO,
            1,
            info.as_mut_ptr().cast(),
            expected,
        )
    };
    if bytes != expected {
        return io::Error::last_os_error().raw_os_error() == Some(libc::ESRCH);
    }
    // SAFETY: libproc reported the exact structure size, so every field is
    // initialized.
    let info = unsafe { info.assume_init() };
    info.pbsi_status == libc::SZOMB || info.pbsi_flags & PROC_FLAG_INEXIT != 0
}

fn classify(pid: i32, info: &libc::proc_bsdinfo) -> Member {
    if info.pbi_status == libc::SZOMB {
        Member::Gone
    } else if info.pbi_flags & PROC_FLAG_INEXIT != 0 {
        Member::Exiting
    } else {
        Member::Live(bsd_identity(pid, info))
    }
}
