//! Program lookups on real folders take a program only from an absolute PATH entry.

use std::env;
use std::ffi::{OsStr, OsString};
use std::fs;
use std::io::{self, ErrorKind};
#[cfg(unix)]
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf};

use mokly_platform::programs;
use tempfile::TempDir;

/// The error that `std::process::Command::spawn` gives for a missing program.
#[cfg(unix)]
const NOT_FOUND: (ErrorKind, Option<i32>) = (ErrorKind::NotFound, Some(libc::ENOENT));
#[cfg(windows)]
const NOT_FOUND: (ErrorKind, Option<i32>) = (ErrorKind::NotFound, None);

/// The kind and the OS code of a lookup result, because `io::Error` has no equality.
fn outcome(result: io::Result<PathBuf>) -> Result<PathBuf, (ErrorKind, Option<i32>)> {
    result.map_err(|error| (error.kind(), error.raw_os_error()))
}

/// Join PATH entries in the form of the platform.
fn search_path(entries: &[&Path]) -> OsString {
    env::join_paths(entries).unwrap()
}

/// Write an executable shell script at `name` under `directory`.
#[cfg(unix)]
fn executable(directory: &Path, name: &str) -> PathBuf {
    let file = directory.join(name);
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(&file, "#!/bin/sh\nexit 0\n").unwrap();
    fs::set_permissions(&file, fs::Permissions::from_mode(0o755)).unwrap();
    file
}

/// Write a regular file at `name` under `directory` that nobody may execute.
#[cfg(unix)]
fn not_executable(directory: &Path, name: &str) -> PathBuf {
    let file = directory.join(name);
    fs::write(&file, "#!/bin/sh\nexit 0\n").unwrap();
    fs::set_permissions(&file, fs::Permissions::from_mode(0o644)).unwrap();
    file
}

/// A relative path that reaches `directory` from the current folder of the test.
#[cfg(unix)]
fn relative_to_current(directory: &Path) -> PathBuf {
    let absolute = directory.canonicalize().unwrap();
    let up_to_root: PathBuf = env::current_dir()
        .unwrap()
        .ancestors()
        .skip(1)
        .map(|_| "..")
        .collect();
    up_to_root.join(absolute.strip_prefix("/").unwrap())
}

#[cfg(unix)]
#[test]
fn find_skips_a_relative_entry_that_reaches_the_program() {
    let reached = TempDir::new().unwrap();
    let absolute = TempDir::new().unwrap();
    let reachable = executable(reached.path(), "tool");
    let expected = executable(absolute.path(), "tool");
    let relative = relative_to_current(reached.path());
    assert_eq!(
        relative.join("tool").canonicalize().unwrap(),
        reachable.canonicalize().unwrap()
    );
    let path = search_path(&[&relative, absolute.path()]);
    assert_eq!(
        outcome(programs::find(OsStr::new("tool"), &path)),
        Ok(expected)
    );
}

#[cfg(unix)]
#[test]
fn find_takes_only_a_regular_file_that_the_process_may_execute() {
    let folder = TempDir::new().unwrap();
    let blocked = TempDir::new().unwrap();
    let linked = TempDir::new().unwrap();
    let target = TempDir::new().unwrap();
    fs::create_dir(folder.path().join("tool")).unwrap();
    not_executable(blocked.path(), "tool");
    let link = linked.path().join("tool");
    symlink(executable(target.path(), "program"), &link).unwrap();
    let path = search_path(&[folder.path(), blocked.path(), linked.path()]);
    assert_eq!(outcome(programs::find(OsStr::new("tool"), &path)), Ok(link));
}

#[cfg(unix)]
#[test]
fn find_reports_a_name_with_a_folder_part_as_a_missing_program() {
    let directory = TempDir::new().unwrap();
    let nested = executable(directory.path(), "bin/tool");
    executable(directory.path(), "tool");
    let path = search_path(&[directory.path()]);
    for name in [
        OsStr::new("bin/tool"),
        OsStr::new("./tool"),
        nested.as_os_str(),
        OsStr::new("missing"),
    ] {
        assert_eq!(
            outcome(programs::find(name, &path)),
            Err(NOT_FOUND),
            "{name:?}"
        );
    }
}

#[cfg(unix)]
#[test]
fn resolve_checks_absolute_programs_and_resolves_relative_ones_against_current() {
    let directory = TempDir::new().unwrap();
    let bare = executable(directory.path(), "tool");
    let nested = executable(directory.path(), "bin/tool");
    let blocked = not_executable(directory.path(), "blocked");
    let path = search_path(&[directory.path()]);
    let base = directory.path().to_owned();
    let current = move || -> io::Result<PathBuf> { Ok(base.clone()) };
    let relative_base = relative_to_current(directory.path());
    let relative_current = move || -> io::Result<PathBuf> { Ok(relative_base.clone()) };
    let failing = || -> io::Result<PathBuf> { Err(io::Error::from(ErrorKind::TimedOut)) };
    let relative = Path::new("bin/tool");
    assert_eq!(
        outcome(programs::resolve(&nested, &path, &failing)),
        Ok(nested.clone()),
        "an absolute executable"
    );
    assert_eq!(
        outcome(programs::resolve(&blocked, &path, &failing)),
        Err(NOT_FOUND),
        "an absolute file without execute access"
    );
    assert_eq!(
        outcome(programs::resolve(relative, &path, &current)),
        Ok(nested),
        "a relative path with a folder part"
    );
    assert_eq!(
        outcome(programs::resolve(relative, &path, &relative_current)),
        Err(NOT_FOUND),
        "a relative path against a relative current folder"
    );
    assert_eq!(
        outcome(programs::resolve(relative, &path, &failing)),
        Err((ErrorKind::TimedOut, None)),
        "the error of the current folder"
    );
    assert_eq!(
        outcome(programs::resolve(Path::new("tool"), &path, &failing)),
        Ok(bare),
        "a bare name"
    );
}

#[cfg(windows)]
#[test]
fn find_adds_exe_only_to_a_name_without_an_extension() {
    let plain = TempDir::new().unwrap();
    let programs_folder = TempDir::new().unwrap();
    fs::write(plain.path().join("tool"), "").unwrap();
    fs::write(programs_folder.path().join("tool.exe"), "").unwrap();
    fs::write(programs_folder.path().join("tool.cmd"), "").unwrap();
    let path = search_path(&[plain.path(), programs_folder.path()]);
    assert_eq!(
        outcome(programs::find(OsStr::new("tool"), &path)),
        Ok(programs_folder.path().join("tool.exe"))
    );
    assert_eq!(
        outcome(programs::find(OsStr::new("tool.cmd"), &path)),
        Ok(programs_folder.path().join("tool.cmd"))
    );
    assert_eq!(
        outcome(programs::find(OsStr::new("missing"), &path)),
        Err(NOT_FOUND)
    );
}

#[cfg(windows)]
#[test]
fn find_launcher_takes_each_entry_in_order_and_then_each_extension_in_order() {
    let first = TempDir::new().unwrap();
    let second = TempDir::new().unwrap();
    fs::write(first.path().join("tool.CMD"), "").unwrap();
    fs::write(second.path().join("tool.EXE"), "").unwrap();
    fs::write(second.path().join("tool.BAT"), "").unwrap();
    let both = search_path(&[first.path(), second.path()]);
    let later = search_path(&[second.path()]);
    let name = OsStr::new("tool");
    assert_eq!(
        outcome(programs::find_launcher(
            name,
            &both,
            Some(OsStr::new(".EXE;;.CMD"))
        )),
        Ok(first.path().join("tool.CMD")),
        "an earlier entry before an earlier extension"
    );
    assert_eq!(
        outcome(programs::find_launcher(
            name,
            &later,
            Some(OsStr::new(".BAT;.EXE"))
        )),
        Ok(second.path().join("tool.BAT")),
        "the order of the extensions"
    );
    assert_eq!(
        outcome(programs::find_launcher(name, &later, None)),
        Ok(second.path().join("tool.EXE")),
        "the extensions of an absent PATHEXT"
    );
}
