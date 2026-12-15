//! The Mokly binary's THP policy at startup and purge delay after ready Changes.

use std::env;
use std::ffi::OsStr;
#[cfg(target_os = "linux")]
use std::os::unix::process::CommandExt;
use std::process::Command;

fn allocator_probe() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .arg("--version")
        .env("MOKLY_TEST_STATIC_FAULTS", "allocator");
    for (name, _) in env::vars_os() {
        if name.eq_ignore_ascii_case(OsStr::new("MIMALLOC_PURGE_DELAY"))
            || name.eq_ignore_ascii_case(OsStr::new("MIMALLOC_RESET_DELAY"))
        {
            command.env_remove(name);
        }
    }
    command
}

#[cfg(target_os = "linux")]
fn huge_pages_probe() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .arg("--version")
        .env("MOKLY_TEST_STATIC_FAULTS", "allocator-huge-pages");
    for (name, _) in env::vars_os() {
        if name.eq_ignore_ascii_case(OsStr::new("MIMALLOC_ALLOW_THP")) {
            command.env_remove(name);
        }
    }
    // SAFETY: The child is single-threaded before exec. prctl uses only integer
    // arguments, allocates nothing, and takes no lock. It clears the child's
    // inherited THP flag for a deterministic startup test.
    unsafe {
        command.pre_exec(|| {
            let _ = libc::prctl(libc::PR_SET_THP_DISABLE, 0, 0, 0, 0);
            Ok(())
        });
    }
    command
}

#[test]
fn reduces_the_default_purge_delay_after_changes() {
    let output = allocator_probe().output().unwrap();
    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        "allocator-purge-delay 1000\nallocator-purge-delay-after-changes 30\n"
    );
}

#[test]
fn preserves_the_purge_delay_from_the_environment() {
    let output = allocator_probe()
        .env("MIMALLOC_PURGE_DELAY", "250")
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        "allocator-purge-delay 250\nallocator-purge-delay-after-changes 250\n"
    );
}

#[cfg(target_os = "linux")]
#[test]
fn turns_off_transparent_huge_pages_at_start() {
    let output = huge_pages_probe().output().unwrap();
    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        "allocator-huge-pages-disabled 1\n"
    );
}

#[cfg(target_os = "linux")]
#[test]
fn keeps_transparent_huge_pages_that_the_environment_allows() {
    let output = huge_pages_probe()
        .env("MIMALLOC_ALLOW_THP", "1")
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(0));
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        "allocator-huge-pages-disabled 0\n"
    );
}
