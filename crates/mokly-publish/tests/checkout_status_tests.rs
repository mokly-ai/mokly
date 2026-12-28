//! Reservation ownership and complete real Git status records.

#[path = "support/checkout.rs"]
mod checkout_support;

#[cfg(target_os = "linux")]
use std::ffi::OsStr;
use std::fs;
use std::io::Write;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::process::Command;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use checkout_support::{checkout, git, init};
use mokly_git::command::{Runner, RunnerMock};
use mokly_git::control;
use mokly_git::system::SystemRunner;
use mokly_platform::processes::SystemProcessGroups;
use mokly_publish::checkout::{Checkout, GitCheckout};
use mokly_publish::hints::SystemOutputHints;
use mokly_publish::runtime::CommandCancellation;
use unimock::{MockFn, Unimock, matching};

#[test]
fn only_exact_regular_reservation_owners_exclude_status_paths() {
    let directory = tempfile::tempdir().unwrap();
    init(directory.path(), false);
    let namespace = directory.path().join(".mokly-export-reservations");
    fs::create_dir(&namespace).unwrap();
    let owner = namespace.join(".owner");
    let cancellation = CommandCancellation::default();
    let checkout = checkout();
    for bytes in [
        b"wrong".as_slice(),
        b"mokly-export-reservations-v1\nextra",
        b"mokly-export-reservations-v1\n",
    ] {
        fs::write(&owner, bytes).unwrap();
        let paths = checkout
            .inspect(directory.path(), &[], &cancellation)
            .unwrap()
            .changed_paths;
        assert_eq!(paths.is_empty(), bytes == b"mokly-export-reservations-v1\n");
    }
    fs::remove_file(&owner).unwrap();
    fs::create_dir(&owner).unwrap();
    fs::write(owner.join("authored.txt"), "not a regular owner").unwrap();
    assert_eq!(
        checkout
            .inspect(directory.path(), &[], &cancellation)
            .unwrap()
            .changed_paths,
        [".mokly-export-reservations/.owner/authored.txt"]
    );
}

#[test]
fn only_the_owner_file_of_a_private_reservation_directory_is_excluded() {
    let directory = tempfile::tempdir().unwrap();
    init(directory.path(), false);
    let owner = b"mokly-export-reservations-v1\n".as_slice();
    for (path, bytes) in [
        ("7-0/.owner", owner),
        ("7-0/authored.txt", b"authored"),
        ("7-1/.owner", b"authored"),
        ("backup/.owner", owner),
    ] {
        let path = directory
            .path()
            .join(format!(".mokly-export-reservations-{path}"));
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }
    assert_eq!(
        checkout()
            .inspect(directory.path(), &[], &CommandCancellation::default())
            .unwrap()
            .changed_paths,
        [
            ".mokly-export-reservations-7-0/authored.txt",
            ".mokly-export-reservations-7-1/.owner",
            ".mokly-export-reservations-backup/.owner",
        ]
    );
}

/// A first build moves its folder between the status of Git and the read of the owner file.
#[test]
fn a_private_reservation_directory_that_moves_after_the_status_is_no_change() {
    let directory = tempfile::tempdir().unwrap();
    init(directory.path(), false);
    let namespace = directory.path().join(".mokly-export-reservations");
    let private = directory.path().join(".mokly-export-reservations-7-0");
    fs::create_dir(&private).unwrap();
    fs::write(private.join(".owner"), "mokly-export-reservations-v1\n").unwrap();
    let git = SystemRunner {
        clock: Arc::new(control::SystemClock::default()),
        cancellation: Arc::new(control::Token::default()),
        groups: Arc::new(SystemProcessGroups),
    };
    let statuses = Arc::new(AtomicUsize::new(0));
    let counted = statuses.clone();
    let runner = Unimock::new(
        RunnerMock::run_cancellable
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, request, cancellation| {
                let output = git.run_cancellable(request, cancellation);
                if request.args[0] == "status" && counted.fetch_add(1, Ordering::Relaxed) == 0 {
                    fs::rename(&private, &namespace).unwrap();
                }
                output
            })),
    );
    let checkout: &dyn Checkout = &GitCheckout {
        hints: Arc::new(SystemOutputHints),
        runner: Arc::new(runner),
    };
    let inspection = checkout
        .inspect(directory.path(), &[], &CommandCancellation::default())
        .unwrap();
    assert_eq!(inspection.changed_paths, Vec::<String>::new());
    assert_eq!(statuses.load(Ordering::Relaxed), 2);
}

#[test]
fn a_deleted_tracked_owner_file_of_a_private_reservation_directory_is_a_change() {
    let directory = tempfile::tempdir().unwrap();
    init(directory.path(), false);
    let private = directory.path().join(".mokly-export-reservations-7-0");
    fs::create_dir(&private).unwrap();
    fs::write(private.join(".owner"), "mokly-export-reservations-v1\n").unwrap();
    git(directory.path(), &["add", "."]);
    git(
        directory.path(),
        &["commit", "-qm", "track a private folder"],
    );
    fs::remove_dir_all(&private).unwrap();
    assert_eq!(
        checkout()
            .inspect(directory.path(), &[], &CommandCancellation::default())
            .unwrap()
            .changed_paths,
        [".mokly-export-reservations-7-0/.owner"]
    );
}

#[cfg(target_os = "linux")]
#[test]
fn a_checkout_in_a_folder_whose_name_is_not_utf8_is_inspected() {
    let directory = tempfile::tempdir().unwrap();
    let root = directory.path().join(OsStr::from_bytes(b"bad-\xff"));
    init(&root, false);
    fs::create_dir(root.join("nested")).unwrap();
    let cancellation = CommandCancellation::default();
    let inspection = checkout()
        .inspect(&root.join("nested"), &[], &cancellation)
        .unwrap();
    assert_eq!(
        inspection.root.as_os_str().as_bytes(),
        root.canonicalize().unwrap().as_os_str().as_bytes()
    );
    assert!(inspection.changed_paths.is_empty());
}

#[cfg(unix)]
#[test]
fn a_symlink_owner_does_not_exclude_an_unowned_namespace() {
    let directory = tempfile::tempdir().unwrap();
    init(directory.path(), false);
    let namespace = directory.path().join(".mokly-export-reservations");
    fs::create_dir(&namespace).unwrap();
    let external = tempfile::NamedTempFile::new().unwrap();
    fs::write(external.path(), b"mokly-export-reservations-v1\n").unwrap();
    std::os::unix::fs::symlink(external.path(), namespace.join(".owner")).unwrap();
    assert_eq!(
        checkout()
            .inspect(directory.path(), &[], &CommandCancellation::default())
            .unwrap()
            .changed_paths,
        [".mokly-export-reservations/.owner"]
    );
}

#[test]
fn deleted_type_changed_unmerged_and_ignored_paths_follow_git_status() {
    let directory = tempfile::tempdir().unwrap();
    init(directory.path(), false);
    let root = directory.path();
    let cancellation = CommandCancellation::default();
    let checkout = checkout();
    fs::write(root.join(".gitignore"), "ignored/\n").unwrap();
    git(root, &["add", ".gitignore"]);
    git(root, &["commit", "-qm", "ignore local output"]);
    fs::create_dir(root.join("ignored")).unwrap();
    fs::write(root.join("ignored/file"), "ignored").unwrap();
    assert!(
        checkout
            .inspect(root, &[], &cancellation)
            .unwrap()
            .changed_paths
            .is_empty()
    );
    fs::remove_file(root.join("source.txt")).unwrap();
    assert_eq!(
        checkout
            .inspect(root, &[], &cancellation)
            .unwrap()
            .changed_paths,
        ["source.txt"]
    );
    git(root, &["checkout", "--", "source.txt"]);
    let object = git(root, &["hash-object", "-w", "source.txt"]);
    let object = object.trim();
    git(
        root,
        &[
            "update-index",
            "--cacheinfo",
            &format!("120000,{object},source.txt"),
        ],
    );
    assert_eq!(
        checkout
            .inspect(root, &[], &cancellation)
            .unwrap()
            .changed_paths,
        ["source.txt"]
    );
    git(root, &["reset", "--hard", "HEAD"]);
    let mut command = Command::new("git");
    command
        .current_dir(root)
        .args(["update-index", "--index-info"])
        .stdin(std::process::Stdio::piped());
    let mut child = command.spawn().unwrap();
    {
        let mut input = child.stdin.take().unwrap();
        write!(input,"0 {}\tsource.txt\n100644 {object} 1\tsource.txt\n100644 {object} 2\tsource.txt\n100644 {object} 3\tsource.txt\n","0".repeat(40)).unwrap();
    }
    assert!(child.wait().unwrap().success());
    assert_eq!(
        checkout
            .inspect(root, &[], &cancellation)
            .unwrap()
            .changed_paths,
        ["source.txt"]
    );
}
