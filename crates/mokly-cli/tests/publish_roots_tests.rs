//! Native publish root selection uses the real process environment.
#![cfg(target_os = "linux")]

use std::env;
use std::process::Command;

use mokly_cli::publication::build::SystemDirectories;

const CASE_ENV: &str = "MOKLY_TEST_PUBLISH_ROOTS_CASE";
const CUSTOM_TMPDIR: &str = "/controlled-publish-tmp";

#[test]
fn host_selects_linux_publish_roots_from_the_child_environment() {
    let executable = env::current_exe().unwrap();
    let cases = [
        ("unset", None),
        ("empty", Some("")),
        ("non-empty", Some(CUSTOM_TMPDIR)),
    ];

    for (case, tmpdir) in cases {
        let mut command = Command::new(&executable);
        command
            .args(["--exact", "host_roots_probe", "--nocapture"])
            .env(CASE_ENV, case)
            .env_remove("TMPDIR")
            .env_remove("TMP")
            .env_remove("TEMP");
        if let Some(value) = tmpdir {
            command.env("TMPDIR", value);
        }
        let output = command.output().unwrap();
        let stdout = String::from_utf8_lossy(&output.stdout);
        assert!(
            output.status.success(),
            "case {case}\n{stdout}\n{}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert!(
            stdout.contains(&format!("publish-roots verified {case}")),
            "child did not report verification for {case}\n{stdout}"
        );
    }
}

#[test]
fn host_roots_probe() {
    let Ok(case) = env::var(CASE_ENV) else {
        return;
    };
    let expected = match case.as_str() {
        "unset" | "empty" => SystemDirectories::new(Some("/var/tmp".into()), "/tmp".into()),
        "non-empty" => SystemDirectories::new(None, CUSTOM_TMPDIR.into()),
        _ => panic!("unknown publish roots test case {case:?}"),
    };
    assert_eq!(
        SystemDirectories::host(),
        expected,
        "environment case {case}"
    );
    println!("publish-roots verified {case}");
}
