//! Write the warnings of the blocking step after the command line is read,
//! before each other line of standard error, and never for help or the version.

use std::process::{Command, Output};

use mokly_cli::version::VERSION;

/// The warnings of the `stream-flags` debug fault, which fails each flag call
/// with `EPERM`.
const WARNINGS: &str = "\
! Mokly could not make standard input blocking: Operation not permitted (os error 1).
! Mokly could not make standard output blocking: Operation not permitted (os error 1).
! Mokly could not make standard error blocking: Operation not permitted (os error 1).
";

fn run_with_failing_flags(arguments: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(arguments)
        .env("MOKLY_TEST_STATIC_FAULTS", "stream-flags")
        .env("MOKLY_OUTPUT", "plain")
        .env_remove("MOKLY_SIDECARS")
        .env_remove("MOKLY_ENDPOINT")
        .env_remove("MOKLY_TOKEN")
        .output()
        .unwrap()
}

#[test]
fn blocking_warnings_come_first_and_never_with_help_or_version() {
    let version = run_with_failing_flags(&["--version"]);
    assert_eq!(version.status.code(), Some(0));
    assert_eq!(version.stdout, format!("{VERSION}\n").as_bytes());
    assert_eq!(String::from_utf8(version.stderr).unwrap(), "");
    let help = run_with_failing_flags(&["build", "--help"]);
    assert_eq!(help.status.code(), Some(0));
    assert!(help.stdout.starts_with(b"Validate, render every view"));
    assert_eq!(String::from_utf8(help.stderr).unwrap(), "");

    let invalid = run_with_failing_flags(&["serve", "--strict"]);
    assert_eq!(invalid.status.code(), Some(1));
    assert_eq!(
        String::from_utf8(invalid.stderr).unwrap(),
        format!("{WARNINGS}[mokly/cli-invalid] --strict belongs to build or publish\n"),
    );
    let helper = run_with_failing_flags(&["connect", "--runner-helper", "gh", "/nonexistent/gh"]);
    assert_eq!(helper.status.code(), Some(1));
    let stderr = String::from_utf8(helper.stderr).unwrap();
    assert!(
        stderr.starts_with(WARNINGS) && stderr.len() > WARNINGS.len(),
        "{stderr}"
    );
}
