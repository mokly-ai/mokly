//! Options for commands that have their own help but stay out of the top-level help.

use clap::Args;
#[cfg(unix)]
use mokly_model::host_origin::HostOrigin;
use mokly_publish::redaction::Secret;

#[cfg(unix)]
use super::values::host_origin_value;
use super::values::{nonempty, secret};

/// Options for the hidden Connect command.
#[derive(Clone, Debug, Args)]
pub struct Connect {
    /// Exchange URL of the host; overrides MOKLY_ENDPOINT.
    #[arg(long, value_parser = nonempty)]
    pub endpoint: Option<String>,
    /// One-use connect code; overrides MOKLY_CONNECT_CODE.
    #[arg(long, value_parser = secret)]
    pub code: Option<Secret>,
    /// Configuration JSON path; otherwise search upward.
    #[arg(long, value_parser = nonempty)]
    pub config: Option<String>,
    /// Machine label; defaults to the host name.
    #[arg(long, value_parser = nonempty)]
    pub name: Option<String>,
}

/// Options for the hidden MCP command, which takes none of its own.
#[cfg(unix)]
#[derive(Clone, Debug, Args)]
pub struct Mcp {}

/// Options for the hidden Host command.
#[cfg(unix)]
#[derive(Clone, Debug, Args)]
pub struct Host {
    /// Configuration JSON path; otherwise search upward.
    #[arg(long, value_name = "PATH", value_parser = nonempty)]
    pub config: Option<String>,
    /// Required origin of the program that reads and frames the catalogue.
    #[arg(long, value_name = "ORIGIN", value_parser = host_origin_value)]
    pub host_origin: Option<HostOrigin>,
    /// Required absolute folder for local host state.
    #[arg(long, value_name = "FOLDER", value_parser = nonempty)]
    pub state: Option<String>,
}
