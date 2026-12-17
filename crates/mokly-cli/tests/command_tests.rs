//! End-to-end binary exit statuses and stream contracts.

#[cfg(unix)]
#[path = "command_streams/blocking_warning_tests.rs"]
mod blocking_warning_tests;
#[cfg(unix)]
mod mcp_command;

use std::fs;
#[cfg(unix)]
use std::io::{Read, Write};
use std::path::Path;
use std::process::{Command, Output};

use mokly_cli::version::VERSION;
#[cfg(unix)]
use rustix::process::geteuid;
use serde_json::Value;
#[cfg(unix)]
use serde_json::json;

fn run(args: &[&str], mode: &str) -> Output {
    Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(args)
        .env("MOKLY_OUTPUT", mode)
        .env_remove("MOKLY_SIDECARS")
        .env_remove("MOKLY_ENDPOINT")
        .env_remove("MOKLY_TOKEN")
        .output()
        .unwrap()
}

#[test]
fn help_and_version_work_in_every_mode_and_subcommand() {
    for mode in ["plain", "rich"] {
        for command in [
            None,
            Some("serve"),
            Some("build"),
            Some("publish"),
            Some("login"),
            Some("logout"),
        ] {
            let mut long = command.into_iter().collect::<Vec<_>>();
            long.push("--help");
            let mut short = command.into_iter().collect::<Vec<_>>();
            short.push("-h");
            let help = run(&long, mode);
            let alias = run(&short, mode);
            assert_eq!(help.status.code(), Some(0));
            assert_eq!(alias.status.code(), Some(0));
            assert_eq!(help.stdout, alias.stdout);
            assert!(help.stderr.is_empty());
            assert!(alias.stderr.is_empty());
            assert!(!help.stdout.contains(&0x1b));
            for flag in ["--version", "-v"] {
                let mut args = command.into_iter().collect::<Vec<_>>();
                args.push(flag);
                let output = run(&args, mode);
                assert_eq!(output.status.code(), Some(0));
                assert_eq!(output.stdout, format!("{}\n", VERSION).as_bytes());
                assert!(output.stderr.is_empty());
            }
        }
    }
}

#[test]
fn serve_checks_configuration_before_it_reports_a_listening_url() {
    let directory = tempfile::TempDir::new().unwrap();
    for args in [vec![], vec!["serve"]] {
        let output = Command::new(env!("CARGO_BIN_EXE_mokly"))
            .args(args)
            .current_dir(directory.path())
            .env("MOKLY_OUTPUT", "plain")
            .env_remove("MOKLY_SIDECARS")
            .output()
            .unwrap();
        assert_eq!(output.status.code(), Some(1));
        assert!(output.stdout.is_empty());
        let error = String::from_utf8(output.stderr).unwrap();
        assert_eq!(error.lines().count(), 1);
        assert!(error.starts_with("[mokly/config-missing] "));
        assert!(!error.contains("stack"));
        assert!(!error.contains("SECRET"));
    }
}

#[test]
fn invalid_commands_exit_one_and_do_not_echo_secrets() {
    let output = run(
        &["publish", "--token=secret/a==", "--unknown=secret/a=="],
        "plain",
    );
    assert_eq!(output.status.code(), Some(1));
    let error = String::from_utf8(output.stderr).unwrap();
    assert!(error.starts_with("[mokly/cli-invalid] "));
    assert!(!error.contains("secret/a=="));
    assert!(!error.contains("stack"));
    let output = run(&["serve", "--strict"], "plain");
    assert_eq!(
        String::from_utf8(output.stderr).unwrap(),
        "[mokly/cli-invalid] --strict belongs to build or publish\n"
    );
}

#[test]
fn version_uses_the_public_package_metadata_and_has_one_final_lf() {
    let package: Value = serde_json::from_str(
        &fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/mokly/package.json"),
        )
        .unwrap(),
    )
    .unwrap();
    let expected = format!("{}\n", package["version"].as_str().unwrap());
    for flag in ["--version", "-v"] {
        let output = run(&[flag], "rich");
        assert_eq!(output.status.code(), Some(0));
        assert_eq!(output.stdout, expected.as_bytes());
        assert!(output.stderr.is_empty());
    }
}

#[cfg(unix)]
#[test]
fn mcp_reads_serve_without_a_proxy_and_exits_one_when_standard_output_closes() {
    let proxy = mcp_command::answering(502);
    let serve = mcp_command::answering(503);
    let (child, input, answers) = mcp_command::start(|command| {
        command
            .env("HTTP_PROXY", &proxy)
            .env("http_proxy", &proxy)
            .env_remove("NO_PROXY")
            .env_remove("no_proxy")
            .env_remove("REQUEST_METHOD")
            .env("MOKLY_SERVE_ORIGIN", &serve);
    });
    {
        let mut input = input;
        {
            let mut answers = answers;
            mcp_command::request(&mut input, &mut answers, mcp_command::INITIALIZE);
            let listed = mcp_command::request(
                &mut input,
                &mut answers,
                r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_entries","arguments":{}}}"#,
            );
            assert_eq!(
                listed["result"],
                json!({"content": [{"type": "text", "text": "Serve answered 503 for its catalogue index."}], "isError": true})
            );
        }
        // The only reader of standard output is closed now, so the answer to
        // the ping fails. The input ends after the ping.
        writeln!(input, "{}", mcp_command::PING).unwrap();
    }
    let (status, stderr) = mcp_command::exit(child);
    assert_eq!(status.code(), Some(1), "{stderr}");
    assert_eq!(stderr.lines().count(), 1, "{stderr}");
    assert!(stderr.contains("standard output failed"), "{stderr}");
}

#[cfg(unix)]
#[test]
fn mcp_exits_one_when_standard_input_fails() {
    let directory = tempfile::TempDir::new().unwrap();
    // A read of a folder fails, so the first read of standard input fails.
    let mut child = mcp_command::command()
        .stdin(fs::File::open(directory.path()).unwrap())
        .spawn()
        .unwrap();
    let mut answers = child.stdout.take().unwrap();
    let (status, error) = mcp_command::exit(child);
    let mut output = Vec::new();
    answers.read_to_end(&mut output).unwrap();
    assert_eq!(status.code(), Some(1), "{error}");
    assert!(output.is_empty());
    assert_eq!(error.lines().count(), 1, "{error}");
    assert!(error.contains("standard input failed"), "{error}");
}

#[cfg(unix)]
#[test]
fn mcp_writes_a_warning_of_the_server_as_one_line_on_standard_error() {
    let serve = mcp_command::serving(mcp_command::INDEX);
    let browser = mcp_command::FakeBrowser::write();
    let (child, input, answers) = mcp_command::start(|command| {
        command
            .env("MOKLY_SERVE_ORIGIN", &serve)
            .env("MOKLY_BROWSER", browser.program());
    });
    {
        let (mut input, mut answers) = (input, answers);
        mcp_command::request(&mut input, &mut answers, mcp_command::INITIALIZE);
        let rendered = mcp_command::request(
            &mut input,
            &mut answers,
            r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"render_entry","arguments":{"path":"guide/start"}}}"#,
        );
        let stopped = format!(
            "The browser {} stopped before it answered: no output.",
            browser.program().display()
        );
        assert_eq!(
            rendered["result"],
            json!({"content": [{"type": "text", "text": stopped}], "isError": true})
        );
    }
    // Chromium refuses its sandbox as root, so a server that runs as root
    // starts the browser without the sandbox at once.
    let cause = if geteuid().is_root() {
        "the server runs as root"
    } else {
        mcp_command::NO_SANDBOX
    };
    let (status, stderr) = mcp_command::exit(child);
    assert_eq!(status.code(), Some(0), "{stderr}");
    assert_eq!(
        stderr,
        format!("! The picture browser runs without Chromium's sandbox: {cause}.\n")
    );
}

#[cfg(unix)]
#[test]
fn mcp_ends_on_sigterm_sigint_and_sighup_as_at_the_end_of_its_input_and_exits_zero() {
    let running: Vec<_> = [libc::SIGTERM, libc::SIGINT, libc::SIGHUP]
        .into_iter()
        .map(|signal| {
            let (child, mut input, mut answers) = mcp_command::start(|command| {
                command.env_remove("MOKLY_SERVE_ORIGIN");
            });
            // The answer shows that the server reads its input, so its
            // handlers take the signal.
            let pong = mcp_command::request(&mut input, &mut answers, mcp_command::PING);
            assert_eq!(pong, json!({"jsonrpc": "2.0", "id": 9, "result": {}}));
            // SAFETY: the PID belongs to this test's live child.
            assert_eq!(unsafe { libc::kill(child.id() as i32, signal) }, 0);
            (signal, child, input, answers)
        })
        .collect();
    for (signal, child, _input, _answers) in running {
        let (status, stderr) = mcp_command::exit(child);
        assert_eq!(status.code(), Some(0), "signal {signal}: {stderr}");
        assert_eq!(stderr, "", "signal {signal}");
    }
}
