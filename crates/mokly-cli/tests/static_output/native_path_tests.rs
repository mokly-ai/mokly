//! Builds into folders whose names are not UTF-8.

use std::ffi::OsStr;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::process::Command;

use tempfile::TempDir;

#[test]
fn two_folders_whose_names_differ_only_in_other_bytes_print_different_lines() {
    let directory = TempDir::new().unwrap();
    fs::write(directory.path().join("mokly.config.json"), "{}").unwrap();
    fs::create_dir(directory.path().join("specs")).unwrap();
    fs::write(directory.path().join("specs/guide.md"), "# Guide").unwrap();
    for (folder, expected) in [
        (&b"site-\xff"[..], "Built Mokly to ./$'site-\\xFF' ("),
        ("site-\u{fffd}".as_bytes(), "Built Mokly to site-\u{fffd} ("),
    ] {
        let output = Command::new(env!("CARGO_BIN_EXE_mokly"))
            .args(["build", "--no-changes", "--out"])
            .arg(OsStr::from_bytes(folder))
            .current_dir(directory.path())
            .env("MOKLY_OUTPUT", "plain")
            .env_remove("MOKLY_PROGRESS")
            .output()
            .unwrap();
        let stdout = String::from_utf8(output.stdout).unwrap();
        assert!(stdout.contains(expected), "{stdout}");
    }
}
