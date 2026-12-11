//! Each entry of the MCP file starts the MCP command of the same binary. The
//! reason of the MCP warning keeps its fixed causes for a short code and
//! redacts the error of the operating system.

use std::fs;
use std::io;
use std::path::Path;

use serde_json::Value;
use tempfile::TempDir;

use crate::grammar::{Cli, Verb};
use crate::parsing::parse;
use crate::redaction::Redactor;

use super::{MOKLY_SERVER, McpFile, McpFileError, SystemMcpFile};

#[test]
fn each_mcp_entry_starts_the_mcp_command_of_the_same_binary() {
    let folder = TempDir::new().unwrap();
    let file = folder.path().join("mcp.json");
    let executable = "/opt/mokly/bin/mokly";
    SystemMcpFile
        .write(&file, Path::new(executable), None)
        .unwrap();

    let written: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    let servers = written["mcpServers"].as_object().unwrap();
    assert_eq!(servers.keys().collect::<Vec<_>>(), [MOKLY_SERVER]);
    for (name, server) in servers {
        assert_eq!(server["command"], executable, "{name}");
        let invocation: Vec<String> = [executable]
            .into_iter()
            .chain(
                server["args"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|argument| argument.as_str().unwrap()),
            )
            .map(str::to_owned)
            .collect();
        let parsed = parse(&invocation);
        assert!(
            matches!(
                &parsed,
                Ok(Cli {
                    command: Some(Verb::Mcp(_)),
                    ..
                })
            ),
            "{name}: {invocation:?} parses as {parsed:?}"
        );
    }
}

#[test]
fn mcp_reasons_keep_fixed_causes_and_redact_system_errors_for_a_short_code() {
    let redactor = Redactor::default().with_secret(Some("e"));
    let write = McpFileError::Write {
        source: io::Error::other("device busy"),
    };
    for (error, expected) in [
        (
            McpFileError::Executable,
            "the Mokly executable path is not Unicode",
        ),
        (
            McpFileError::Directory,
            "the MCP file has no parent directory",
        ),
        (write, "d[redacted]vic[redacted] busy"),
    ] {
        assert_eq!(redactor.redact(&error.reason()), expected, "{error:?}");
    }
}
