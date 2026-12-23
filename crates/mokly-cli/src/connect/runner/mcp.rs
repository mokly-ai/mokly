//! Write the Mokly MCP entry with the fixed local origin for the run.

use std::collections::BTreeMap;
use std::io;
use std::net::SocketAddr;
use std::path::Path;

use mokly_model::fixed;
use serde_json::json;
use tempfile::NamedTempFile;
use thiserror::Error;

use crate::redaction::Message;

/// The name of the Mokly entry of the MCP file, which the agent runner reads.
pub const MOKLY_SERVER: &str = "mokly";

/// Prepare the agent runner's MCP registration before the first turn.
pub trait McpFile: Send + Sync {
    /// Write the registration for the executable and the bound local address.
    fn write(
        &self,
        path: &Path,
        executable: &Path,
        origin: Option<SocketAddr>,
    ) -> Result<(), McpFileError>;
}

/// Write the registration to a private file and replace it atomically.
pub struct SystemMcpFile;

/// Why the Mokly MCP registration could not be written.
#[derive(Debug, Error)]
pub enum McpFileError {
    /// JSON requires a Unicode executable path.
    #[error("[mokly-cli/connect] the Mokly executable path is not Unicode")]
    Executable,
    /// The registration path did not name a directory.
    #[error("[mokly-cli/connect] the MCP file has no parent directory")]
    Directory,
    /// The file could not be written or installed.
    #[error("[mokly-cli/connect] {source}")]
    Write {
        /// The file operation error.
        source: io::Error,
    },
}

impl McpFileError {
    /// Give the reason for the Connect warning.
    pub(in crate::connect) fn reason(&self) -> Message {
        match self {
            Self::Executable => Message::from(fixed!("the Mokly executable path is not Unicode")),
            Self::Directory => Message::from(fixed!("the MCP file has no parent directory")),
            Self::Write { source } => Message::new().input(source),
        }
    }
}

impl McpFile for SystemMcpFile {
    fn write(
        &self,
        path: &Path,
        executable: &Path,
        origin: Option<SocketAddr>,
    ) -> Result<(), McpFileError> {
        let program = executable.to_str().ok_or(McpFileError::Executable)?;
        let directory = path.parent().ok_or(McpFileError::Directory)?;
        match write(path, directory, program, origin) {
            Ok(()) => Ok(()),
            Err(source) => Err(McpFileError::Write { source }),
        }
    }
}

fn write(
    path: &Path,
    directory: &Path,
    program: &str,
    origin: Option<SocketAddr>,
) -> io::Result<()> {
    let env: BTreeMap<_, _> = origin
        .map(|address| ("MOKLY_SERVE_ORIGIN", format!("http://{address}")))
        .into_iter()
        .collect();
    let config = json!({
        "mcpServers": {
            (MOKLY_SERVER): { "type": "stdio", "command": program, "args": ["mcp"], "env": env }
        }
    });
    let mut file = NamedTempFile::new_in(directory)?;
    serde_json::to_writer(&mut file, &config)?;
    file.persist(path)?;
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/mcp_tests.rs"]
mod mcp_tests;
