//! Each entry of the MCP file of Connect starts the MCP command of the same
//! binary.

use std::ffi::OsString;
use std::fs;
use std::path::Path;

use mokly_cli::connect::runner::mcp::{MOKLY_SERVER, McpFile, SystemMcpFile};
use mokly_cli::grammar::{Cli, Verb};
use mokly_cli::parsing::parse;
use serde_json::Value;
use tempfile::TempDir;

#[test]
fn connect_each_mcp_entry_starts_the_mcp_command_of_the_same_binary() {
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
        let invocation: Vec<OsString> = [executable]
            .into_iter()
            .chain(
                server["args"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|argument| argument.as_str().unwrap()),
            )
            .map(OsString::from)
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
