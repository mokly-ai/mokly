//! Run the real binary into each start failure that ends Connect before the link.

use std::env;
use std::ffi::OsStr;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::panic;
use std::path::Path;
use std::process::{Command, Output};

use tempfile::TempDir;
use tokio::sync::mpsc::error::TryRecvError;

use super::checkout_tests::{commit, git, init};
use super::host::{CODE, TestHost};
use super::http::guarded;
use super::parallel;
use super::process_path::{Tool, child_path_entries};

/// A code that the grammar refuses and that spells no part of a failure text.
const INVALID_CODE: &str = "bad*code";
/// A valid machine label.
const NAME: &str = "--name=build-box";

/// The folder where a case starts the command.
pub(super) struct Start {
    /// The text of `mokly.config.json`, or `None` for no file.
    config: Option<&'static str>,
    /// Whether the folder is a Git repository with an origin remote.
    repository: bool,
    /// Whether that repository has a commit.
    commit: bool,
}

/// A committed checkout with a valid configuration.
pub(super) const CHECKOUT: Start = Start {
    config: Some("{}"),
    repository: true,
    commit: true,
};

/// One start failure. One input that differs from a valid start causes it.
struct Case {
    /// Names the case, and the thread that runs it.
    label: &'static str,
    /// The arguments after `connect`.
    args: &'static [&'static str],
    /// The environment variable that the case leaves out.
    unset: Option<&'static str>,
    /// The environment variable that the case sets to other bytes.
    replace: Option<(&'static str, &'static [u8])>,
    /// The folder where the command starts.
    start: Start,
    /// The error line. `{searched}` stands for the folders that discovery searched.
    error: &'static str,
}

/// The cases. Each endpoint failure also leaves out the code, so that a
/// regression that accepts its endpoint stops at the code check and sends no
/// exchange to a real host.
const CASES: [Case; 11] = [
    Case {
        label: "empty endpoint variable",
        args: &[NAME],
        unset: Some("MOKLY_CONNECT_CODE"),
        replace: Some(("MOKLY_ENDPOINT", b"")),
        start: CHECKOUT,
        error: "[mokly/cli-invalid] MOKLY_ENDPOINT is empty; unset it to use Mokly Cloud or set an exchange URL",
    },
    Case {
        label: "empty endpoint",
        args: &["--endpoint=", NAME],
        unset: Some("MOKLY_CONNECT_CODE"),
        replace: None,
        start: CHECKOUT,
        error: "[mokly/cli-invalid] invalid value '' for '--endpoint <ENDPOINT>': value must not be empty",
    },
    Case {
        label: "endpoint variable that is not Unicode",
        args: &[NAME],
        unset: Some("MOKLY_CONNECT_CODE"),
        replace: Some(("MOKLY_ENDPOINT", b"https://host.example/\xff")),
        start: CHECKOUT,
        error: "[mokly/cli-invalid] connect endpoint must be an https URL, or an http URL on a loopback host, without user information or a fragment",
    },
    Case {
        label: "http endpoint on a remote host",
        args: &["--endpoint=http://host.example/exchange", NAME],
        unset: Some("MOKLY_CONNECT_CODE"),
        replace: None,
        start: CHECKOUT,
        error: "[mokly/cli-invalid] connect endpoint must be an https URL, or an http URL on a loopback host, without user information or a fragment",
    },
    Case {
        label: "no code",
        args: &[NAME],
        unset: Some("MOKLY_CONNECT_CODE"),
        replace: None,
        start: CHECKOUT,
        error: "[mokly/cli-invalid] connect requires --code or MOKLY_CONNECT_CODE",
    },
    Case {
        label: "invalid code option",
        args: &["--code", INVALID_CODE, NAME],
        unset: None,
        replace: None,
        start: CHECKOUT,
        error: "[mokly/cli-invalid] connect code must have 1 to 256 letters, digits, - or _",
    },
    Case {
        label: "label of control characters",
        args: &["--name=\u{1b}"],
        unset: None,
        replace: None,
        start: CHECKOUT,
        error: "[mokly/cli-invalid] --name must contain a character other than a control character",
    },
    Case {
        label: "no configuration",
        args: &[NAME],
        unset: None,
        replace: None,
        start: Start {
            config: None,
            ..CHECKOUT
        },
        error: "[mokly/config-missing] no mokly.config.json found; searched: {searched}",
    },
    Case {
        label: "invalid configuration",
        args: &[NAME],
        unset: None,
        replace: None,
        start: Start {
            config: Some(r#"{"unknownField":true}"#),
            ..CHECKOUT
        },
        error: "[mokly/config-invalid] mokly.config.json:1:2: unknown configuration field: unknownField",
    },
    Case {
        label: "outside a work tree",
        args: &[NAME],
        unset: None,
        replace: None,
        start: Start {
            repository: false,
            commit: false,
            ..CHECKOUT
        },
        error: "[mokly/git-failed] Connect requires a Git checkout. The configuration is outside a Git work tree.",
    },
    Case {
        label: "no commit",
        args: &[NAME],
        unset: None,
        replace: None,
        start: Start {
            commit: false,
            ..CHECKOUT
        },
        error: "[mokly/git-failed] Connect requires a Git checkout with a commit.",
    },
];

#[tokio::test]
async fn connect_start_failures_print_their_error_and_never_reach_the_host() {
    guarded(async {
        let mut host = TestHost::start(Vec::new(), Vec::new()).await;
        let endpoint = host.endpoint.clone();
        tokio::task::spawn_blocking(move || {
            parallel::each(CASES.map(|case| (case.label.to_owned(), case)), |case| {
                check(&case, &endpoint);
            });
        })
        .await
        .unwrap_or_else(|error| panic::resume_unwind(error.into_panic()));
        assert!(matches!(host.requests.try_recv(), Err(TryRecvError::Empty)));
    })
    .await;
}

/// Run one case, then check its status, its output, and its secrets.
///
/// Stderr must hold the error line and nothing else, so a library event that
/// repeats the error fails the case.
fn check(case: &Case, endpoint: &str) {
    let temporary = TempDir::new().unwrap();
    let root = fs::canonicalize(temporary.path()).unwrap();
    let checkout = root.join("checkout");
    let home = root.join("home");
    fs::create_dir(&home).unwrap();
    write(&case.start, &checkout);

    let output = run(case, &checkout, &home, endpoint, &root);
    let stderr = String::from_utf8(output.stderr).unwrap();
    let error = case.error.replace("{searched}", &searched(&checkout));
    assert_eq!(output.status.code(), Some(1), "{stderr}");
    assert_eq!(String::from_utf8(output.stdout).unwrap(), "");
    assert_eq!(stderr, format!("{error}\n"));
    for secret in [CODE, INVALID_CODE] {
        assert!(!stderr.contains(secret), "{stderr}");
    }
}

/// Write the start folder of a case.
pub(super) fn write(start: &Start, folder: &Path) {
    fs::create_dir_all(folder.join("specs")).unwrap();
    fs::write(
        folder.join("specs/home.screen.html"),
        "---\ntitle: Home\n---\n<h1>Home</h1>",
    )
    .unwrap();
    if let Some(config) = start.config {
        fs::write(folder.join("mokly.config.json"), config).unwrap();
    }
    if start.repository {
        init(folder);
        git(
            folder,
            &[
                "remote",
                "add",
                "origin",
                "https://git.example/team/site.git",
            ],
        );
    }
    if start.commit {
        commit(folder);
    }
}

/// The `connect` command with a cleared environment and its own home.
///
/// Git stops its search for a repository below `ceiling`, so no repository
/// around the temporary folder changes a case.
pub(super) fn command(checkout: &Path, home: &Path, endpoint: &str, ceiling: &Path) -> Command {
    let path = env::join_paths(child_path_entries(home, None, &[Tool::Git])).unwrap();
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .env_clear()
        .arg("connect")
        .current_dir(checkout)
        .env("MOKLY_OUTPUT", "plain")
        .env("MOKLY_ENDPOINT", endpoint)
        .env("MOKLY_CONNECT_CODE", CODE)
        .env("PATH", path)
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .env("HOME", home)
        .env("TMPDIR", home)
        .env("XDG_CACHE_HOME", home.join("cache"))
        .env("XDG_STATE_HOME", home.join("state"))
        .env("GIT_CEILING_DIRECTORIES", ceiling)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_COUNT", "0");
    command
}

fn run(case: &Case, checkout: &Path, home: &Path, endpoint: &str, ceiling: &Path) -> Output {
    let mut command = command(checkout, home, endpoint, ceiling);
    command.args(case.args);
    if let Some(variable) = case.unset {
        command.env_remove(variable);
    }
    if let Some((variable, value)) = case.replace {
        command.env(variable, OsStr::from_bytes(value));
    }
    command.output().unwrap()
}

/// List each folder from the start folder up to the filesystem root.
fn searched(start: &Path) -> String {
    start
        .ancestors()
        .map(|folder| folder.display().to_string())
        .collect::<Vec<_>>()
        .join(", ")
}
