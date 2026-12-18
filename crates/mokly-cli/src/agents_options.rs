//! CLI options for installing the embedded agent skill.

use clap::{Args, Subcommand, ValueEnum};

use crate::grammar::standalone_help;

/// Commands that set up coding agents.
#[derive(Clone, Debug, Subcommand)]
pub enum Agents {
    /// Add the Mokly skill to Claude Code and Codex.
    #[command(
        about = "Add the Mokly skill to Claude Code and Codex",
        defer(standalone_help)
    )]
    Install(AgentsInstall),
}

/// Options for installing the Mokly skill.
#[derive(Clone, Debug, Args)]
pub struct AgentsInstall {
    /// Install in your home folder instead of this repository
    #[arg(long, display_order = 1)]
    pub global: bool,
    /// Install for one agent: claude or codex (default both)
    #[arg(
        long,
        value_enum,
        value_name = "AGENT",
        hide_possible_values = true,
        display_order = 2
    )]
    pub agent: Option<Agent>,
    /// Replace a SKILL.md that holds another skill
    #[arg(long, display_order = 3)]
    pub force: bool,
}

/// Agent selected by `--agent`.
#[derive(Clone, Copy, Debug, Eq, PartialEq, ValueEnum)]
pub enum Agent {
    /// Claude Code.
    Claude,
    /// Codex.
    Codex,
}
