//! Git and persisted machine IDs at their real operating system boundaries.

#[cfg(target_os = "linux")]
use std::ffi::OsStr;
use std::fs;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::os::unix::ffi::OsStringExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

use mokly_cli::connect::checkout::{BranchValue, CheckoutError, CheckoutReader, GitCheckout};
use mokly_cli::connect::state::{MachineIds, StateFolder, checkout_id, location};
use mokly_git::{control, system::SystemRunner};
use mokly_link::wire::Branch;
use mokly_link::wire::exchange::Platform;
use mokly_model::output::repository::Repository;
use mokly_platform::processes::SystemProcessGroups;
use sha2::{Digest, Sha256};
use tempfile::TempDir;

pub(super) fn git(root: &Path, args: &[&str]) -> String {
    let result = Command::new("git")
        .current_dir(root)
        .args(args)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("LC_ALL", "C")
        .output()
        .unwrap();
    assert!(
        result.status.success(),
        "{args:?}: {}",
        String::from_utf8_lossy(&result.stderr)
    );
    String::from_utf8_lossy(&result.stdout).into_owned()
}

pub(super) fn init(root: &Path) {
    git(root, &["init", "--initial-branch=main"]);
}

pub(super) fn commit(root: &Path) -> String {
    git(
        root,
        &[
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "commit",
            "--no-gpg-sign",
            "--allow-empty",
            "-m",
            "Fixture commit",
        ],
    );
    git(root, &["rev-parse", "HEAD"]).trim_end().into()
}

pub(super) fn reader() -> Arc<dyn CheckoutReader> {
    Arc::new(GitCheckout {
        runner: Arc::new(SystemRunner {
            clock: Arc::new(control::SystemClock::default()),
            cancellation: Arc::new(control::Token::default()),
            groups: Arc::new(SystemProcessGroups),
        }),
    })
}

#[test]
fn connect_reads_the_real_nested_checkout_and_uses_origin_or_sole_remote() {
    let temporary = TempDir::new().unwrap();
    #[cfg(target_os = "linux")]
    let root = temporary.path().join(OsStr::from_bytes(b"work-\xff"));
    #[cfg(not(target_os = "linux"))]
    let root = temporary.path().join("work-tree");
    fs::create_dir(&root).unwrap();
    let nested = root.join("docs");
    fs::create_dir(&nested).unwrap();
    let config = nested.join("mokly.config.json");
    fs::write(&config, "{}").unwrap();
    init(&root);
    let head = commit(&root);
    git(
        &root,
        &["remote", "add", "backup", "git@git.example:team/backup.git"],
    );
    let reader = reader();
    assert_eq!(
        reader.read(&config).unwrap().repository,
        Repository {
            host: "git.example".into(),
            owner: "team".into(),
            name: "backup".into()
        }
    );
    git(
        &root,
        &[
            "remote",
            "add",
            "origin",
            "https://secret@git.example/group/nested/project.git",
        ],
    );
    let checkout = reader.read(&config).unwrap();
    assert_eq!(checkout.root, root.canonicalize().unwrap());
    assert_eq!(checkout.config, config.canonicalize().unwrap());
    assert_eq!(checkout.config_path, "docs/mokly.config.json");
    assert_eq!(checkout.head_sha, head);
    assert_eq!(
        checkout.branch,
        BranchValue::Named(Branch::new("main").unwrap())
    );
    assert_eq!(
        checkout.repository,
        Repository {
            host: "git.example".into(),
            owner: "group/nested".into(),
            name: "project".into()
        }
    );
    assert_eq!(
        checkout.head_contents.as_deref(),
        Some(b"ref: refs/heads/main\n".as_slice())
    );
    assert_eq!(checkout.head_file, checkout.root.join(".git/HEAD"));

    git(&root, &["remote", "rename", "origin", "elsewhere"]);
    assert_eq!(reader.read(&config).unwrap_err(), CheckoutError::Repository);
}

#[test]
fn connect_distinguishes_no_work_tree_no_commit_detached_and_invalid_branch() {
    let temp = TempDir::new().unwrap();
    let root = temp.path();
    let config = root.join("mokly.config.json");
    fs::write(&config, "{}").unwrap();
    let reader = reader();
    assert_eq!(reader.read(&config).unwrap_err(), CheckoutError::WorkTree);
    init(root);
    git(
        root,
        &[
            "remote",
            "add",
            "origin",
            "https://git.example/team/site.git",
        ],
    );
    assert_eq!(reader.read(&config).unwrap_err(), CheckoutError::Commit);
    let head = commit(root);
    let invalid = format!("topic/{}/suffix", "a".repeat(248));
    git(root, &["branch", "-m", &invalid]);
    let checkout = reader.read(&config).unwrap();
    assert_eq!(checkout.branch, BranchValue::Invalid(invalid.into_bytes()));
    assert_eq!(checkout.branch.wire(), None);
    git(root, &["checkout", "--detach", &head]);
    let checkout = reader.read(&config).unwrap();
    assert_eq!(checkout.branch, BranchValue::Detached);
    assert_eq!(checkout.branch.wire(), None);
}

#[test]
fn connect_checkout_identity_hashes_raw_paths_and_lf_delimiters() {
    let root = PathBuf::from(std::ffi::OsString::from_vec(b"/checkout/\xff".to_vec()));
    let expected = Sha256::digest(
        b"0123456789abcdef0123456789abcdef\n/checkout/\xff\ndocs/mokly.config.json\n",
    );
    let expected: String = expected[..8]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    assert_eq!(
        checkout_id(
            "0123456789abcdef0123456789abcdef",
            &root,
            "docs/mokly.config.json"
        ),
        expected
    );
}

#[test]
fn connect_creates_one_machine_id_and_replaces_an_invalid_file() {
    let temp = TempDir::new().unwrap();
    let state = StateFolder {
        path: Some(temp.path().join("state")),
    };
    let path = temp.path().join("state/machine-id");
    let ids: &dyn MachineIds = &state;
    let first = ids.load().unwrap();
    assert_eq!(first.len(), 32);
    assert!(
        first
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    );
    assert_eq!(fs::read_to_string(&path).unwrap(), format!("{first}\n"));
    assert_eq!(ids.load().unwrap(), first);

    fs::write(&path, "invalid\n").unwrap();
    let next = ids.load().unwrap();
    assert_ne!(next, "invalid");
    assert_eq!(next.len(), 32);
    assert_eq!(fs::read_to_string(&path).unwrap(), format!("{next}\n"));
    assert_eq!(ids.load().unwrap(), next);
}

#[test]
fn connect_uses_the_platform_state_folder_and_ignores_relative_xdg() {
    let home = Path::new("/home/local");
    let xdg = Path::new("/data/state");
    assert_eq!(
        location(Platform::Linux, Some(xdg), Some(home)),
        Some(xdg.join("mokly"))
    );
    assert_eq!(
        location(Platform::Linux, Some(Path::new("relative")), Some(home)),
        Some(home.join(".local/state/mokly"))
    );
    assert_eq!(
        location(Platform::Macos, Some(xdg), Some(home)),
        Some(home.join("Library/Application Support/Mokly"))
    );
    assert_eq!(location(Platform::Linux, Some(Path::new("")), None), None);
}
