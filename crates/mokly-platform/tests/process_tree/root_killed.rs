//! A tree tells a root that its kill ended from a root that exited by itself.

use std::process::{Command, Stdio};

use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree, SystemProcessGroups};

fn start(unix: &str, windows: &str) -> ProcessTree {
    let (shell, option, script) = if cfg!(windows) {
        ("cmd", "/C", windows)
    } else {
        ("sh", "-c", unix)
    };
    let mut command = Command::new(shell);
    command
        .args([option, script])
        .stdin(Stdio::null())
        .stdout(Stdio::null());
    SystemProcessGroups.configure(&mut command).unwrap();
    SystemProcessGroups
        .attach(command.spawn().unwrap())
        .unwrap()
}

#[test]
fn a_kill_that_ends_a_running_root_counts_also_after_later_kills() {
    let tree = start("exec sleep 60", "ping -n 60 127.0.0.1");
    assert!(!tree.root_killed());
    tree.kill().unwrap();
    assert!(tree.root_killed());
    assert!(!tree.wait().unwrap().success());
    tree.kill().unwrap();
    assert!(tree.root_killed());
}

#[test]
fn a_root_that_exited_by_itself_keeps_its_status_and_counts_no_kill() {
    let tree = start("exit 23", "exit 23");
    assert_eq!(tree.wait().unwrap().code(), Some(23));
    tree.kill().unwrap();
    assert!(!tree.root_killed());
    assert_eq!(tree.wait().unwrap().code(), Some(23));
}
