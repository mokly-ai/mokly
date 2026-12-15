//! Real Git-visible files and the stricter all-file Rust length contract.

use std::fs;
#[cfg(unix)]
use std::os::unix::fs::symlink;

use super::support::{FixtureFactory, TemporaryFixtures, failure, success};

fn lines(count: usize) -> String {
    (1..=count)
        .map(|number| format!("//! Line {number}\n"))
        .collect()
}

#[test]
fn untracked_rust_is_checked_and_all_audits_unchanged_main_files() {
    let fixture = TemporaryFixtures.create();
    fixture.write("crates/old.rs", &lines(301));
    fixture.baseline();
    failure(
        fixture.xtask(&["rust-file-length-lint"]),
        "old.rs: 301 lines",
    );
    failure(
        fixture.xtask(&["rust-file-length-lint", "--all"]),
        "old.rs: 301 lines",
    );
    fixture.write("crates/old.rs", "//! Valid\n");
    fixture.write("xtask/new.rs", &lines(301));
    failure(
        fixture.xtask(&["rust-file-length-lint"]),
        "new.rs: 301 lines",
    );
    fixture.write("xtask/new.rs", "//! Valid\n");
    fixture.write("crates/old.rs", &lines(302));
    failure(
        fixture.xtask(&["rust-file-length-lint"]),
        "old.rs: 302 lines",
    );
    fs::remove_file(fixture.root().join("crates/old.rs")).unwrap();
    success(fixture.xtask(&["rust-file-length-lint"]));
}

#[test]
fn changed_rust_file_types_are_checked() {
    let fixture = TemporaryFixtures.create();
    fixture.write("source.txt", &lines(301));
    fixture.write("crates/README.md", "# Fixture\n");
    #[cfg(unix)]
    symlink("../source.txt", fixture.root().join("crates/linked.rs")).unwrap();
    #[cfg(windows)]
    fixture.write("crates/linked.rs/source.rs", &lines(301));
    fixture.baseline();
    failure(fixture.xtask(&["rust-file-length-lint"]), "301 lines");
    #[cfg(unix)]
    fs::remove_file(fixture.root().join("crates/linked.rs")).unwrap();
    #[cfg(windows)]
    fs::remove_dir_all(fixture.root().join("crates/linked.rs")).unwrap();
    fixture.write("crates/linked.rs", &lines(301));
    failure(
        fixture.xtask(&["rust-file-length-lint"]),
        "linked.rs: 301 lines",
    );
}

#[test]
fn whitespace_finds_untracked_files_but_obeys_gitignore() {
    let fixture = TemporaryFixtures.create();
    fixture.write("target/ignored.txt", " ");
    success(fixture.xtask(&["whitespace"]));
    fixture.write("new file.txt", "bad \n");
    failure(fixture.xtask(&["whitespace"]), "trailing whitespace");
    fixture.write("new file.txt", "bad");
    failure(fixture.xtask(&["whitespace"]), "missing final newline");
}

#[test]
fn cli_lists_stages_and_rejects_unknown_options() {
    let fixture = TemporaryFixtures.create();
    let help = success(fixture.xtask(&["--help"]));
    for command in [
        "check",
        "mokly-fixtures",
        "email-templates",
        "openapi",
        "toolchain-pins",
        "rust-file-length-lint",
    ] {
        assert!(help.contains(command), "{command}: {help}");
    }
    let help = success(fixture.xtask(&["check", "--help"]));
    for suite in [
        "repository",
        "viewer",
        "browser",
        "native",
        "cloud-crates",
        "toolchain-pins",
        "cloud-app",
        "cloud-desktop",
    ] {
        assert!(help.contains(suite), "{suite}: {help}");
    }
    failure(
        fixture.run(env!("CARGO_BIN_EXE_xtask"), &["not-a-command"]),
        "unrecognized subcommand",
    );
    failure(
        fixture.run(env!("CARGO_BIN_EXE_xtask"), &["check", "--unknown"]),
        "unexpected argument",
    );
}
