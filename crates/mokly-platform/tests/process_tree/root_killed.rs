//! A tree tells a root that its kill ended from a root that exited by itself.

use std::process::{ChildStdin, Command, Stdio};
use std::sync::Mutex;

use mokly_platform::error::Result;
use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree, SystemProcessGroups};

fn command(unix: &str, windows: &str) -> Command {
    let (shell, option, script) = if cfg!(windows) {
        ("cmd", "/C", windows)
    } else {
        ("sh", "-c", unix)
    };
    let mut command = Command::new(shell);
    command.args([option, script]).stdout(Stdio::null());
    SystemProcessGroups.configure(&mut command).unwrap();
    command
}

fn start(unix: &str, windows: &str) -> ProcessTree {
    let child = command(unix, windows).stdin(Stdio::null()).spawn();
    SystemProcessGroups.attach(child.unwrap()).unwrap()
}

/// A kill that comes too late: the root runs its own exit when its input ends.
struct Late {
    input: Mutex<Option<ChildStdin>>,
    _guard: Box<dyn ProcessGroup>,
}

impl ProcessGroup for Late {
    fn terminate(&self) -> Result<()> {
        self.kill()
    }

    fn kill(&self) -> Result<()> {
        drop(self.input.lock().unwrap().take());
        Ok(())
    }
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

#[test]
fn a_root_that_exits_by_itself_during_the_kill_counts_no_kill() {
    let mut child = command("read line; exit 23", "set /p line= & exit 23")
        .stdin(Stdio::piped())
        .spawn()
        .unwrap();
    let input = Mutex::new(child.stdin.take());
    let tree = SystemProcessGroups.attach(child).unwrap();
    let (child, guard) = tree.into_parts();
    let late = Late {
        input,
        _guard: guard,
    };
    let tree = ProcessTree::new(child, Box::new(late));
    tree.kill().unwrap();
    assert!(!tree.root_killed());
    assert_eq!(tree.wait().unwrap().code(), Some(23));
}
