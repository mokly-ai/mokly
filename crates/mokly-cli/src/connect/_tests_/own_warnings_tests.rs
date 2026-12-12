//! Each warning of the command keeps its fixed words and its seconds for a
//! short code, and redacts its reason.

use std::io;

use runner_core::Error;

use crate::connect::runner::gh_wrapper::GhWrapperError;
use crate::connect::runner::mcp::McpFileError;
use crate::output::{Mode, Style};
use crate::redaction::Redactor;

use super::ConnectWarning;

#[test]
fn each_warning_keeps_its_fixed_words_and_seconds_for_a_short_code_and_redacts_its_reason() {
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    let redactor = Redactor::default()
        .with_secret(Some("e"))
        .with_secret(Some("3"));
    let system = io::Error::other("device busy");
    let gh_write = GhWrapperError::Write {
        source: io::Error::other("device busy"),
    };
    let runner = Error::Task;
    let cases = [
        (
            "serve start",
            ConnectWarning::ServeStartFailed {
                reason: &system,
                retry_in_seconds: 3,
            },
            "! Serve could not start: d[redacted]vic[redacted] busy. Retrying in 3 s.\n",
        ),
        (
            "child end",
            ConnectWarning::ChildEndFailed(&system),
            "! A child process could not be ended: d[redacted]vic[redacted] busy.\n",
        ),
        (
            "serve output read",
            ConnectWarning::ServeOutputReadFailed(&system),
            "! Serve output could not be read: d[redacted]vic[redacted] busy.\n",
        ),
        (
            "serve line too long",
            ConnectWarning::ServeLineTooLong,
            "! A serve output line was too long to show.\n",
        ),
        (
            "report line too long",
            ConnectWarning::ReportLineTooLong,
            "! A serve report line was too long to read.\n",
        ),
        (
            "machine ID",
            ConnectWarning::MachineIdUnusable,
            "! Connect could not use the machine ID file. This run uses a temporary ID.\n",
        ),
        (
            "runner stopped with an error",
            ConnectWarning::RunnerStopped {
                error: Some(&runner),
                retry_in_seconds: 3,
            },
            "! The agent runner stopped: [runn[redacted]r-cor[redacted]] runn[redacted]r task fail[redacted]d. Retrying in 3 s.\n",
        ),
        (
            "runner exited",
            ConnectWarning::RunnerStopped {
                error: None,
                retry_in_seconds: 3,
            },
            "! The agent runner stopped: it exited. Retrying in 3 s.\n",
        ),
        (
            "origin start",
            ConnectWarning::OriginStartFailed(&system),
            "! Connect could not start the local serve origin: d[redacted]vic[redacted] busy.\n",
        ),
        (
            "origin accept",
            ConnectWarning::OriginAcceptFailed(&system),
            "! Connect could not accept a local serve request: d[redacted]vic[redacted] busy.\n",
        ),
        (
            "MCP register",
            ConnectWarning::McpRegisterFailed(&McpFileError::Directory),
            "! Connect could not register the Mokly MCP server: the MCP file has no parent directory.\n",
        ),
        (
            "gh helper prepare with a fixed cause",
            ConnectWarning::GhHelperPrepareFailed(&GhWrapperError::Path),
            "! Connect could not prepare the gh helper: the PATH cannot be written to the environment file.\n",
        ),
        (
            "gh helper prepare with a system error",
            ConnectWarning::GhHelperPrepareFailed(&gh_write),
            "! Connect could not prepare the gh helper: d[redacted]vic[redacted] busy.\n",
        ),
        (
            "runner files prepare",
            ConnectWarning::RunnerFilesPrepareFailed(&system),
            "! Connect could not prepare the agent runner files: d[redacted]vic[redacted] busy.\n",
        ),
        (
            "runner filter prepare",
            ConnectWarning::RunnerFilterPrepareFailed(&runner),
            "! Connect could not prepare the agent runner filter: [runn[redacted]r-cor[redacted]] runn[redacted]r task fail[redacted]d.\n",
        ),
        (
            "runner files delete",
            ConnectWarning::RunnerFilesDeleteFailed(&system),
            "! Connect could not delete the agent runner files: d[redacted]vic[redacted] busy.\n",
        ),
    ];
    for (name, warning, expected) in cases {
        assert_eq!(warning.line(&style, &redactor), expected, "{name}");
    }
}
