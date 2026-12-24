//! Private publication directory allocation and cleanup, and the scratch files of
//! `publish` and `build` when `TMPDIR` is empty.

use std::fs;
use std::io::ErrorKind;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
#[cfg(unix)]
use std::time::{Duration, SystemTime};

use mokly_cli::publication::build::{Directories, SystemDirectories};
use mokly_cli::publication::error::{DirectoryFailure, Error, Result};

#[cfg(unix)]
#[expect(
    dead_code,
    reason = "publish and build use the configurable runner and Git fixtures"
)]
mod changes_support;
#[cfg(target_os = "linux")]
mod publish_support;

#[test]
fn allocation_uses_the_first_usable_root() {
    let repository = tempfile::tempdir().unwrap();
    let preferred = tempfile::tempdir().unwrap();
    let fallback = tempfile::tempdir().unwrap();
    let directories = SystemDirectories::new(
        Some(preferred.path().to_path_buf()),
        fallback.path().to_path_buf(),
    );
    assert_allocated_under(directories.create(repository.path()), preferred.path());
}

#[test]
fn allocation_falls_back_when_the_first_root_is_missing() {
    let repository = tempfile::tempdir().unwrap();
    let temporary = tempfile::tempdir().unwrap();
    let directories = SystemDirectories::new(
        Some(temporary.path().join("missing-preferred")),
        temporary.path().to_path_buf(),
    );
    assert_allocated_under(directories.create(repository.path()), temporary.path());
}

#[test]
fn allocation_returns_the_last_root_error_when_both_fail() {
    let repository = tempfile::tempdir().unwrap();
    let temporary = tempfile::tempdir().unwrap();
    let missing = temporary.path().join("missing-fallback");
    let directories =
        SystemDirectories::new(Some(repository.path().to_path_buf()), missing.clone());
    let result = directories.create(repository.path());
    assert!(
        matches!(
            &result,
            Err(Error::Directory {
                temporary_root,
                reason: DirectoryFailure::Unavailable { source },
            }) if temporary_root == &missing && source.kind() == ErrorKind::NotFound
        ),
        "{result:?}"
    );
}

fn assert_allocated_under(result: Result<PathBuf>, root: &Path) {
    let root = dunce::canonicalize(root).unwrap();
    assert!(
        matches!(&result, Ok(directory) if directory.parent() == Some(root.as_path())),
        "expected a private directory under {root:?}, got {result:?}"
    );
    #[cfg(unix)]
    assert_eq!(
        result.unwrap().metadata().unwrap().permissions().mode() & 0o777,
        0o700
    );
}

#[test]
fn cleanup_removes_the_allocated_private_directory_with_its_reservations() {
    let repository = tempfile::tempdir().unwrap();
    let temporary = tempfile::tempdir().unwrap();
    let directories: &dyn Directories = &SystemDirectories::new(None, temporary.path().into());
    let private = directories.create(repository.path()).unwrap();
    assert!(private.is_dir());
    let site = private.join("site");
    fs::create_dir(&site).unwrap();
    fs::create_dir_all(private.join(".mokly-export-reservations/locks/site")).unwrap();
    fs::write(
        private.join(".mokly-export-reservations/.owner"),
        "mokly-export-reservations-v1\n",
    )
    .unwrap();
    directories.remove(&private).unwrap();
    assert!(!private.exists());
}

#[test]
fn successful_cleanup_removes_owned_siblings_but_preserves_symlink_targets() {
    let repository = tempfile::tempdir().unwrap();
    let temporary = tempfile::tempdir().unwrap();
    let directories: &dyn Directories = &SystemDirectories::new(None, temporary.path().into());
    let private = directories.create(repository.path()).unwrap();
    assert!(private.is_dir());
    let site = private.join("site");
    fs::create_dir(&site).unwrap();
    fs::write(site.join("index.html"), "snapshot").unwrap();
    let sibling = private.join("private-note");
    fs::write(&sibling, "owned").unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(repository.path(), private.join("external")).unwrap();
    fs::write(repository.path().join("keep.txt"), "source").unwrap();
    directories.remove(&private).unwrap();
    assert!(!site.exists());
    assert!(!sibling.exists());
    assert!(!private.exists());
    assert_eq!(
        fs::read_to_string(repository.path().join("keep.txt")).unwrap(),
        "source"
    );
}

/// A repository with a head commit, whose cold base extraction makes both Git scratch
/// directories. The root has a fixed modification time, so a new or removed entry shows.
/// Its ignored `.context` folder takes the output of a build.
#[cfg(unix)]
fn cold_base_repository(unchanged: SystemTime) -> tempfile::TempDir {
    let repository = changes_support::base(&[
        (
            "mokly.config.json",
            r#"{"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
        ),
        (".gitattributes", "postcss.mjs filter=identity\n"),
        ("postcss.mjs", "export default {plugins:[]};"),
        ("package.json", r#"{"name":"base-package"}"#),
        ("style.css", "p{color:red}"),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<p>Before</p>",
        ),
    ]);
    let root = repository.path();
    changes_support::git(root, &["config", "filter.identity.smudge", "cat"]);
    changes_support::git(root, &["switch", "-c", "fixture-head"]);
    changes_support::write(root, "package.json", r#"{"name":"head-package"}"#);
    changes_support::git(
        root,
        &[
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.test",
            "commit",
            "-qam",
            "fixture head",
        ],
    );
    fs::create_dir(root.join(".context")).unwrap();
    fs::File::open(root)
        .unwrap()
        .set_modified(unchanged)
        .unwrap();
    repository
}

#[cfg(target_os = "linux")]
#[test]
fn publish_with_empty_tmpdir_keeps_cold_git_scratch_outside_the_checkout() {
    let unchanged = SystemTime::UNIX_EPOCH + Duration::from_secs(946_684_800);
    let repository = cold_base_repository(unchanged);
    let root = repository.path();
    let endpoint = publish_support::rejecting_endpoint();
    let output = changes_support::run_configured(
        root,
        &[
            "publish",
            "--base",
            "fixture-base",
            "--debug-timings",
            "--repository",
            "example.test/team/catalogue",
            "--endpoint",
            &endpoint,
            "--token",
            "fixture-token",
        ],
        None,
        &[
            ("TMPDIR", ""),
            ("GITHUB_ACTIONS", "false"),
            ("MOKLY_SIDECARS", "1"),
        ],
        "plain",
    );
    let stdout = String::from_utf8(output.stdout).unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    let site = stdout
        .lines()
        .find_map(|line| line.strip_prefix("Mokly publish build: "))
        .unwrap_or_else(|| panic!("publish reported no build path: {stderr}"));
    let site = Path::new(site);
    let private = site.parent().unwrap();
    assert!(private.is_absolute());
    assert!(!private.starts_with(dunce::canonicalize(root).unwrap()));
    assert_eq!(site.file_name().unwrap(), "site");
    assert!(
        private
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with("mokly-publish-")
    );
    fs::remove_dir_all(private).unwrap();
    assert_eq!(output.status.code(), Some(1), "{stderr}");
    assert!(stderr.contains("[mokly/upload-failed]"), "{stderr}");
    assert_cold_extraction(&stderr);
    assert_eq!(
        fs::metadata(root).unwrap().modified().unwrap(),
        unchanged,
        "cold publish added or removed an entry in the checkout root"
    );
}

#[cfg(unix)]
#[test]
fn build_with_empty_tmpdir_keeps_cold_git_scratch_outside_the_checkout() {
    let unchanged = SystemTime::UNIX_EPOCH + Duration::from_secs(946_684_800);
    let repository = cold_base_repository(unchanged);
    let root = repository.path();
    let output = changes_support::run_configured(
        root,
        &[
            "build",
            "--base",
            "fixture-base",
            "--debug-timings",
            "--out",
            ".context/site",
        ],
        None,
        &[("TMPDIR", ""), ("MOKLY_SIDECARS", "1")],
        "plain",
    );
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    assert_cold_extraction(&stderr);
    assert_eq!(
        fs::metadata(root).unwrap().modified().unwrap(),
        unchanged,
        "cold build added or removed an entry in the checkout root"
    );
}

#[cfg(unix)]
fn assert_cold_extraction(stderr: &str) {
    let extracted = stderr
        .lines()
        .filter_map(|line| line.strip_prefix("[mokly:timing] "))
        .map(|line| serde_json::from_str::<serde_json::Value>(line).unwrap())
        .any(|event| event["stage"] == "review.base-extraction" && event["action"] == "extract");
    assert!(
        extracted,
        "the command did not extract the cold base: {stderr}"
    );
}
