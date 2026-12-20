//! CLI options for installing the embedded agent skills.

use clap::builder::PossibleValuesParser;
use clap::{Args, Subcommand, ValueEnum};

use crate::embedded_skills::{EMBEDDED_SKILLS, EmbeddedSkill};
use crate::grammar::standalone_help;

/// Commands that manage the Mokly skills.
#[derive(Clone, Debug, Subcommand)]
pub enum Skills {
    /// Add the Mokly skills to Claude Code and Codex.
    #[command(
        about = "Add the Mokly skills to Claude Code and Codex",
        defer(standalone_help)
    )]
    Install(SkillsInstall),
}

/// Options for installing the Mokly skills.
#[derive(Clone, Debug, Args)]
pub struct SkillsInstall {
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
    /// Install one skill (default all)
    #[arg(
        long,
        value_name = "SKILL",
        value_parser = PossibleValuesParser::new(EMBEDDED_SKILLS.iter().map(EmbeddedSkill::name)),
        hide_possible_values = true,
        display_order = 3
    )]
    pub skill: Option<String>,
    /// Replace a SKILL.md that holds another skill
    #[arg(long, display_order = 4)]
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
