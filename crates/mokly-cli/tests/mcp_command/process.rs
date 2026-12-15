//! The command and first request that the MCP process tests share.

use std::process::{Command, Stdio};

/// The `initialize` request of a client.
pub const INITIALIZE: &str = r#"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"command_tests","version":"1"}}}"#;

/// The `mokly mcp` command of the crate's binary, with piped standard output
/// and standard error.
pub fn command() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .arg("mcp")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    command
}
