//! Temporary root selection and fallback for the private publish directory.

use std::ffi::OsStr;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use crate::publication::error::{DirectoryFailure, Error};

use super::{create_in_roots, temporary_roots};

const LINUX_ROOTS: [&str; 2] = ["/var/tmp", "/tmp"];

#[test]
fn unset_tmpdir_prefers_var_tmp_with_tmp_fallback() {
    assert_eq!(
        temporary_roots(None, Some(LINUX_ROOTS.map(Path::new)), Path::new("/tmp")),
        (Some(Path::new("/var/tmp")), Path::new("/tmp")),
    );
}

#[test]
fn empty_tmpdir_prefers_var_tmp_with_tmp_fallback() {
    assert_eq!(
        temporary_roots(
            Some(OsStr::new("")),
            Some(LINUX_ROOTS.map(Path::new)),
            Path::new("")
        ),
        (Some(Path::new("/var/tmp")), Path::new("/tmp")),
    );
}

#[test]
fn non_empty_tmpdir_uses_only_the_system_temporary_root() {
    assert_eq!(
        temporary_roots(
            Some(OsStr::new("/custom-temp")),
            Some(LINUX_ROOTS.map(Path::new)),
            Path::new("/custom-temp")
        ),
        (None, Path::new("/custom-temp")),
    );
}

#[test]
fn without_linux_roots_every_tmpdir_uses_only_the_system_temporary_root() {
    for tmpdir in [None, Some(OsStr::new("")), Some(OsStr::new("/custom-temp"))] {
        assert_eq!(
            temporary_roots(tmpdir, None, Path::new("/system-temp")),
            (None, Path::new("/system-temp")),
            "TMPDIR={tmpdir:?}"
        );
    }
}

#[test]
fn first_successful_root_stops_fallback() {
    let mut attempts = Vec::new();
    let result = create_in_roots(
        (Some(Path::new("/var/tmp")), Path::new("/tmp")),
        &mut |root| {
            attempts.push(root.to_path_buf());
            Ok(root.join("mokly-publish-test"))
        },
    );
    assert_eq!(result.unwrap(), Path::new("/var/tmp/mokly-publish-test"));
    assert_eq!(attempts, [PathBuf::from("/var/tmp")]);
}

#[test]
fn first_failure_falls_back_to_second_root() {
    let mut attempts = Vec::new();
    let result = create_in_roots(
        (Some(Path::new("/var/tmp")), Path::new("/tmp")),
        &mut |root| {
            attempts.push(root.to_path_buf());
            if root == Path::new("/var/tmp") {
                Err(Error::Directory {
                    temporary_root: root.into(),
                    reason: DirectoryFailure::InsideRepository,
                })
            } else {
                Ok(root.join("mokly-publish-test"))
            }
        },
    );
    assert_eq!(result.unwrap(), Path::new("/tmp/mokly-publish-test"));
    assert_eq!(attempts, [PathBuf::from("/var/tmp"), PathBuf::from("/tmp")]);
}

#[test]
fn all_root_failures_return_the_last_directory_error() {
    let mut attempts = Vec::new();
    let result = create_in_roots(
        (Some(Path::new("/var/tmp")), Path::new("/tmp")),
        &mut |root| {
            attempts.push(root.to_path_buf());
            let reason = if root == Path::new("/var/tmp") {
                DirectoryFailure::InsideRepository
            } else {
                DirectoryFailure::Unavailable {
                    source: ErrorKind::PermissionDenied.into(),
                }
            };
            Err(Error::Directory {
                temporary_root: root.into(),
                reason,
            })
        },
    );
    assert!(
        matches!(
            &result,
            Err(Error::Directory {
                temporary_root,
                reason: DirectoryFailure::Unavailable { source },
            }) if temporary_root == Path::new("/tmp") && source.kind() == ErrorKind::PermissionDenied
        ),
        "{result:?}"
    );
    assert_eq!(attempts, [PathBuf::from("/var/tmp"), PathBuf::from("/tmp")]);
}
