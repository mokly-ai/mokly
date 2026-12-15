//! CLI options for sign-in, status, and sign-out.

use clap::{Args, Command};

use crate::grammar::nonempty;

/// Options for sign-in and local login status.
#[derive(Clone, Debug, Args)]
pub struct Login {
    /// Receiver; overrides MOKLY_ENDPOINT (default https://api.mokly.ai).
    #[arg(long, value_parser = nonempty, display_order = 1)]
    pub endpoint: Option<String>,
    /// Add scopes to the defaults, separated by commas.
    #[arg(long, value_name = "SCOPES", value_parser = nonempty, display_order = 2)]
    pub scope: Option<String>,
    /// Print the address and read a pasted code.
    #[arg(long, display_order = 3)]
    pub no_browser: bool,
    /// Print the stored login of the receiver.
    #[arg(long, display_order = 4)]
    pub status: bool,
}

/// Options for sign-out.
#[derive(Clone, Debug, Args)]
pub struct Logout {
    /// Receiver; overrides MOKLY_ENDPOINT (default https://api.mokly.ai).
    #[arg(long, value_parser = nonempty, display_order = 1)]
    pub endpoint: Option<String>,
}

pub(crate) fn login_help(command: Command) -> Command {
    command
        .mut_arg("version", |argument| argument.display_order(0))
        .mut_arg("debug_timings", |argument| argument.hide(true))
}
