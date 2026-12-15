//! Child THP policy distinguishes an inherited flag from Mokly's own change.

#![cfg(target_os = "linux")]

use std::process::Command;

use mokly_platform::huge_pages::{keep_host_setting, turn_off_for_process};
use mokly_platform::processes::{ProcessGroups, SystemProcessGroups};

#[test]
fn children_reset_only_the_transparent_huge_pages_flag_that_mokly_set() {
    let groups: &dyn ProcessGroups = &SystemProcessGroups;

    set_thp_disabled(1);
    assert!(!turn_off_for_process());
    let mut inherited = child_status();
    groups.configure(&mut inherited).unwrap();
    assert_status(inherited, "THP_enabled:\t0\n");

    set_thp_disabled(0);
    assert!(turn_off_for_process());
    let mut isolated = child_status();
    groups.configure(&mut isolated).unwrap();
    assert_status(isolated, "THP_enabled:\t1\n");

    let mut browser = child_status();
    keep_host_setting(&mut browser);
    assert_status(browser, "THP_enabled:\t1\n");

    let mut plain = child_status();
    groups.configure_plain(&mut plain).unwrap();
    assert_status(plain, "THP_enabled:\t0\n");
}

fn set_thp_disabled(disabled: libc::c_int) {
    // SAFETY: This Linux operation takes integer arguments and changes only the
    // process THP flag. This test binary has one test, so no other test races it.
    let result = unsafe { libc::prctl(libc::PR_SET_THP_DISABLE, disabled, 0, 0, 0) };
    assert_eq!(result, 0, "{}", std::io::Error::last_os_error());
}

fn child_status() -> Command {
    let mut command = Command::new("grep");
    command.args(["THP_enabled", "/proc/self/status"]);
    command
}

fn assert_status(mut command: Command, expected: &str) {
    let output = command.output().unwrap();
    assert_eq!(output.status.code(), Some(0));
    assert_eq!(String::from_utf8(output.stdout).unwrap(), expected);
}
