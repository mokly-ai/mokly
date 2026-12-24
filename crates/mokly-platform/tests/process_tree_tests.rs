//! Process ownership across Unix sessions, with helper re-exec and cleanup.

#[cfg(unix)]
mod process_tree;

#[cfg(unix)]
mod unix {
    //! Unix ownership checks for live descendants and exited, unreaped roots.

    #[cfg(target_os = "linux")]
    use std::ffi::OsStr;
    #[cfg(target_os = "linux")]
    use std::io::{BufRead, BufReader};
    use std::mem::MaybeUninit;
    #[cfg(target_os = "linux")]
    use std::os::unix::ffi::OsStrExt;
    #[cfg(target_os = "linux")]
    use std::os::unix::fs::symlink;
    #[cfg(target_os = "linux")]
    use std::os::unix::process::CommandExt;
    use std::os::unix::process::ExitStatusExt;
    use std::process::Command;
    #[cfg(target_os = "linux")]
    use std::process::Stdio;

    use mokly_platform::processes::{ProcessGroup, ProcessGroups, SystemProcessGroups};

    use crate::process_tree::fixture::Tree;
    use crate::process_tree::unix_helpers::run_helper;
    #[cfg(target_os = "linux")]
    use crate::process_tree::unix_status::parent;
    use crate::process_tree::unix_status::{alive, reaped, wait_gone};

    /// An unreaped child keeps its identity even after it has stopped running.
    #[test]
    fn attachment_and_stops_succeed_after_the_child_exits_before_reaping() {
        let mut command = Command::new("sh");
        command.args(["-c", "exit 23"]);
        SystemProcessGroups.configure(&mut command).unwrap();
        let child = command.spawn().unwrap();
        let pid = child.id();
        let mut info = MaybeUninit::<libc::siginfo_t>::uninit();
        // SAFETY: This PID is our unreaped child. The aligned buffer has the
        // exact siginfo_t size. WNOWAIT observes exit without reaping the child.
        let waited = unsafe {
            libc::waitid(
                libc::P_PID,
                pid,
                info.as_mut_ptr(),
                libc::WEXITED | libc::WNOWAIT,
            )
        };
        let wait_error = std::io::Error::last_os_error();
        let group = SystemProcessGroups.attach(child);
        let terminated = group.as_ref().map(|group| group.terminate());
        let killed = group.as_ref().map(|group| group.kill());
        let was_alive = alive(i32::try_from(pid).unwrap());
        let status = group.as_ref().map(|group| group.wait());
        assert_eq!(waited, 0, "waitid failed: {wait_error}");
        assert!(
            group.is_ok(),
            "attachment failed: {:?}",
            group.as_ref().err()
        );
        assert!(
            matches!(terminated, Ok(Ok(()))),
            "terminate failed: {terminated:?}"
        );
        assert!(matches!(killed, Ok(Ok(()))), "kill failed: {killed:?}");
        assert!(!was_alive, "an exited, unreaped child is not alive");
        assert_eq!(status.unwrap().unwrap().code(), Some(23));
    }

    /// The root keeps its ID, and so its group number, until the tree drops.
    #[test]
    fn a_process_tree_reaps_its_exited_root_only_when_it_drops() {
        let mut command = Command::new("sh");
        command.args(["-c", "exit 23"]);
        SystemProcessGroups.configure(&mut command).unwrap();
        let child = command.spawn().unwrap();
        let pid = child.id();
        let tree = SystemProcessGroups.attach(child).unwrap();
        let status = tree.wait().unwrap();
        let reaped_after_wait = reaped(pid);
        let killed = tree.kill();
        let reaped_after_kill = reaped(pid);
        drop(tree);
        assert_eq!(status.code(), Some(23));
        assert!(!reaped_after_wait, "the wait reaped the root");
        assert!(matches!(killed, Ok(())), "kill failed: {killed:?}");
        assert!(!reaped_after_kill, "the kill reaped the root");
        assert!(reaped(pid), "the drop left the root unreaped");
    }

    #[test]
    fn a_process_tree_reports_the_signal_that_ended_its_root() {
        let mut command = Command::new("sleep");
        command.arg("60");
        SystemProcessGroups.configure(&mut command).unwrap();
        let child = command.spawn().unwrap();
        let tree = SystemProcessGroups.attach(child).unwrap();
        tree.kill().unwrap();
        assert_eq!(tree.wait().unwrap().signal(), Some(libc::SIGKILL));
    }

    /// Linux names a process after its program file, whose name can hold any bytes.
    #[cfg(target_os = "linux")]
    #[test]
    fn a_child_whose_name_is_not_utf8_attaches_and_stops() {
        let directory = tempfile::tempdir().unwrap();
        let program = directory.path().join(OsStr::from_bytes(b"shell-\xff"));
        symlink("/bin/sh", &program).unwrap();
        let mut command = Command::new(program);
        command
            .arg0("sh")
            .args(["-c", "echo ready; read release"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped());
        SystemProcessGroups.configure(&mut command).unwrap();
        let mut child = command.spawn().unwrap();
        let mut ready = String::new();
        BufReader::new(child.stdout.take().unwrap())
            .read_line(&mut ready)
            .unwrap();
        assert_eq!(ready, "ready\n");
        let attached = SystemProcessGroups.attach(child);
        assert!(
            attached.is_ok(),
            "attachment failed: {:?}",
            attached.as_ref().err()
        );
        let tree = attached.unwrap();
        tree.kill().unwrap();
        assert_eq!(tree.wait().unwrap().signal(), Some(libc::SIGKILL));
    }

    #[test]
    fn kill_stops_a_descendant_in_a_new_session() {
        let tree = Tree::start("kill");
        assert!(tree.pids.iter().all(|pid| alive(*pid)));
        tree.root.kill().unwrap();
        tree.root.wait().unwrap();
        for &pid in &tree.pids {
            wait_gone(pid);
        }
    }

    #[test]
    fn terminate_then_kill_stops_an_ignoring_new_session_tree() {
        let tree = Tree::start("ignore");
        assert!(tree.pids.iter().all(|pid| alive(*pid)));
        tree.root.terminate().unwrap();
        tree.root.wait().unwrap();
        assert!(tree.pids.iter().all(|pid| alive(*pid)));
        tree.root.kill().unwrap();
        for &pid in &tree.pids {
            wait_gone(pid);
        }
    }

    #[test]
    fn kill_keeps_a_child_whose_intermediate_parent_dies_after_terminate() {
        let tree = Tree::start("parent-exits");
        assert!(tree.pids.iter().all(|pid| alive(*pid)));
        tree.root.terminate().unwrap();
        tree.root.wait().unwrap();
        wait_gone(tree.pids[0]);
        assert!(alive(tree.pids[1]));
        tree.root.kill().unwrap();
        wait_gone(tree.pids[1]);
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn kill_stops_an_orphan_adopted_by_the_owned_subreaper() {
        let tree = Tree::start("orphan");
        wait_gone(tree.pids[0]);
        assert!(alive(tree.pids[1]));
        assert_eq!(parent(tree.pids[1]), tree.root.id() as i32);
        tree.root.kill().unwrap();
        tree.root.wait().unwrap();
        wait_gone(tree.pids[1]);
    }

    #[test]
    fn new_session_helper() {
        run_helper();
    }
}
