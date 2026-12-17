//! The standalone setup command and its screen override.

use clap::{Args, Command, ValueEnum};

use super::values::nonempty;

/// Options for setting up Mokly in a package.
#[derive(Clone, Debug, Args)]
pub struct Init {
    /// Configuration JSON path to write (default mokly.config.json).
    #[arg(long, value_parser = nonempty, display_order = 0)]
    pub config: Option<String>,
    /// First screen kind, react or html; otherwise detected.
    #[arg(
        long,
        value_name = "SCREEN",
        hide_possible_values = true,
        display_order = 2
    )]
    pub screen: Option<ScreenKind>,
    /// Skip the agent skill and the AGENTS.md block.
    #[arg(long, display_order = 3)]
    pub no_agent_files: bool,
}

/// The kind of starter screen to write.
#[derive(Clone, Copy, Debug, Eq, PartialEq, ValueEnum)]
pub enum ScreenKind {
    /// A React entry module.
    React,
    /// A standalone HTML screen.
    Html,
}

pub(super) fn init_help(command: Command) -> Command {
    command
        .mut_arg("version", |argument| argument.display_order(1))
        .mut_arg("debug_timings", |argument| argument.hide(true))
}
