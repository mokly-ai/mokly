//! Complete end-state command grammar.

use std::path::PathBuf;

use clap::{ArgAction, Args, Command, Parser, Subcommand};
use mokly_publish::redaction::Secret;
use mokly_server::host_origin::HostHeaders;

pub use crate::login_options::{Login, Logout};
pub use crate::skills_options::{Agent, Skills, SkillsInstall};
use crate::version::VERSION;

mod values;

pub(crate) use self::values::nonempty;
use self::values::{host_origin, nonempty_path, positive, secret};

/// Parsed public CLI; absent subcommand selects watched Serve.
#[derive(Debug, Parser)]
#[command(
    name = "mokly",
    version = VERSION,
    disable_version_flag = true,
    propagate_version = true,
    args_conflicts_with_subcommands = true,
    about = "Build and browse static mockup catalogues",
    after_help = "Configuration: search upward for mokly.config.json, or pass --config PATH.",
    disable_help_subcommand = true, color = clap::ColorChoice::Never
)]
pub struct Cli {
    /// Show the installed package version.
    #[arg(short = 'v', long, global = true, action = ArgAction::Version)]
    pub version: Option<bool>,
    /// Options for the default Serve command.
    #[command(flatten)]
    pub common: Common,
    /// Default Serve options when no subcommand is supplied.
    #[command(flatten)]
    pub serve: Serve,
    /// Selected command; omission runs Serve.
    #[command(subcommand)]
    pub command: Option<Verb>,
}

/// Shared command options.
#[derive(Clone, Debug, Default, Args)]
pub struct Common {
    /// Configuration JSON path; otherwise search upward.
    #[arg(long, value_parser = nonempty_path())]
    pub config: Option<PathBuf>,
    /// Comparison base ref; overrides review.base (default origin/main).
    #[arg(long, value_parser = nonempty, allow_hyphen_values = false)]
    pub base: Option<String>,
    /// Run lifecycle scripts during base dependency installation.
    #[arg(long, conflicts_with = "no_base_install_scripts")]
    pub base_install_scripts: bool,
    /// Keep lifecycle scripts disabled during base dependency installation.
    #[arg(long)]
    pub no_base_install_scripts: bool,
    /// Sidecar count; defaults to MOKLY_SIDECARS or the core count.
    #[arg(long, value_parser = positive)]
    pub sidecars: Option<usize>,
    /// Count provenance retained before CLI option normalization.
    #[arg(skip)]
    pub sidecar_source: SidecarSource,
    /// Validated environment override for every sidecar request deadline.
    #[arg(skip)]
    pub sidecar_timeout_ms: Option<u64>,
    /// Write timing JSON to stderr and select plain output.
    #[arg(long, global = true)]
    pub debug_timings: bool,
}

/// Whether a normalized sidecar count is exact or uses memory admission.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum SidecarSource {
    /// The command or environment supplies an exact count.
    #[default]
    Explicit,
    /// The core count supplies an upper bound for memory admission.
    Default,
}

/// Serve-only options; watch is enabled unless --no-watch is supplied.
#[derive(Clone, Debug, Default, Args)]
pub struct Serve {
    /// Starting port, 0 through 65535 (default 4173).
    #[arg(long)]
    pub port: Option<u16>,
    /// Let one host page origin read and frame the catalogue.
    #[arg(long, value_name = "ORIGIN", value_parser = host_origin)]
    pub host_origin: Option<HostHeaders>,
    /// Watch source files (the default).
    #[arg(long, conflicts_with = "no_watch")]
    pub watch: bool,
    /// Serve one snapshot without watching files.
    #[arg(long)]
    pub no_watch: bool,
    /// Open the catalogue after its URL is ready.
    #[arg(long)]
    pub open: bool,
}

/// Options for an explicit Serve command.
#[derive(Clone, Debug, Args)]
pub struct ServeCommand {
    /// Shared Serve options.
    #[command(flatten)]
    pub common: Common,
    /// Serve-only options.
    #[command(flatten)]
    pub options: Serve,
}

/// Static-build options.
#[derive(Clone, Debug, Args)]
pub struct Build {
    /// Shared build options.
    #[command(flatten)]
    pub common: Common,
    /// Static output directory (default mokly-static/).
    #[arg(long, value_parser = nonempty_path())]
    pub out: Option<PathBuf>,
    /// Fail on warnings, except base dependencies, before installing output.
    #[arg(long)]
    pub strict: bool,
    /// Skip comparisons and base lookup.
    #[arg(long, conflicts_with = "base")]
    pub no_changes: bool,
}

/// Publication options.
#[derive(Clone, Debug, Args)]
pub struct Publish {
    /// Shared publication options.
    #[command(flatten)]
    pub common: Common,
    /// Receiver or Plan endpoint; overrides MOKLY_ENDPOINT (default https://api.mokly.ai).
    #[arg(long, value_parser = nonempty)]
    pub endpoint: Option<String>,
    /// Bearer credential; overrides MOKLY_TOKEN and the stored login.
    #[arg(long, value_parser = secret)]
    pub token: Option<Secret>,
    /// Project to publish to, as workspace/project or a unique project slug.
    #[arg(long, value_parser = nonempty)]
    pub project: Option<String>,
    /// Repository identity as host/owner/name.
    #[arg(long, value_parser = nonempty)]
    pub repository: Option<String>,
    /// Maximum parallel Blob requests, 1 through 32.
    #[arg(long, default_value = "8", value_parser = clap::value_parser!(u8).range(1..=32))]
    pub upload_concurrency: u8,
    /// Fail on warnings, except base dependencies, before uploading.
    #[arg(long)]
    pub strict: bool,
    /// Skip comparisons and base lookup.
    #[arg(long, conflicts_with = "base")]
    pub no_changes: bool,
}

/// Options for the hidden Connect command.
#[derive(Clone, Debug, Args)]
pub struct Connect {
    /// Exchange URL of the host; overrides MOKLY_ENDPOINT (default https://api.mokly.ai/v1/connect/exchange).
    #[arg(long, value_parser = nonempty)]
    pub endpoint: Option<String>,
    /// One-use connect code; overrides MOKLY_CONNECT_CODE.
    #[arg(long, value_parser = secret)]
    pub code: Option<Secret>,
    /// Configuration JSON path; otherwise search upward.
    #[arg(long, value_parser = nonempty_path())]
    pub config: Option<PathBuf>,
    /// Machine label; defaults to the host name.
    #[arg(long, value_parser = nonempty)]
    pub name: Option<String>,
}

/// Options for the hidden MCP command, which takes none of its own.
#[cfg(unix)]
#[derive(Clone, Debug, Args)]
pub struct Mcp {}

/// CLI commands.
#[derive(Debug, Subcommand)]
pub enum Verb {
    /// Serve the catalogue and comparisons; watch by default.
    Serve(ServeCommand),
    /// Validate, render every view, and write the static site.
    Build(Build),
    /// Build into a private directory and upload.
    Publish(Publish),
    /// Sign the CLI in to a receiver.
    #[command(defer(standalone_help))]
    Login(Login),
    /// Sign the CLI out of a receiver.
    #[command(defer(standalone_help))]
    Logout(Logout),
    /// Manage the Mokly skills for coding agents.
    #[command(
        subcommand,
        about = "Manage the Mokly skills for coding agents",
        defer(standalone_help)
    )]
    Skills(Skills),
    #[command(hide = true, about = "Link this checkout to a host")]
    /// Link this checkout to a host.
    Connect(Connect),
    #[cfg(unix)]
    #[command(
        hide = true,
        about = "Serve the Mokly MCP tools on standard input and output"
    )]
    /// Serve the Mokly MCP tools on standard input and output.
    Mcp(Mcp),
}

impl Verb {
    /// Stable command name used in unavailable-command diagnostics.
    pub fn name(&self) -> &'static str {
        match self {
            Self::Serve(_) => "serve",
            Self::Build(_) => "build",
            Self::Publish(_) => "publish",
            Self::Login(_) => "login",
            Self::Logout(_) => "logout",
            Self::Skills(_) => "skills",
            Self::Connect(_) => "connect",
            #[cfg(unix)]
            Self::Mcp(_) => "mcp",
        }
    }
}

impl Cli {
    /// Shared options of the selected command.
    pub fn common(&self) -> &Common {
        match &self.command {
            Some(Verb::Serve(command)) => &command.common,
            Some(Verb::Build(command)) => &command.common,
            Some(Verb::Publish(command)) => &command.common,
            Some(Verb::Connect(_) | Verb::Login(_) | Verb::Logout(_) | Verb::Skills(_)) | None => {
                &self.common
            }
            #[cfg(unix)]
            Some(Verb::Mcp(_)) => &self.common,
        }
    }

    /// Mutable shared options of the selected command.
    pub fn common_mut(&mut self) -> &mut Common {
        match &mut self.command {
            Some(Verb::Serve(command)) => &mut command.common,
            Some(Verb::Build(command)) => &mut command.common,
            Some(Verb::Publish(command)) => &mut command.common,
            Some(Verb::Connect(_) | Verb::Login(_) | Verb::Logout(_) | Verb::Skills(_)) | None => {
                &mut self.common
            }
            #[cfg(unix)]
            Some(Verb::Mcp(_)) => &mut self.common,
        }
    }
}

impl Common {
    /// Return the one-run base install script override, when supplied.
    pub fn base_install_scripts_override(&self) -> Option<bool> {
        if self.base_install_scripts {
            Some(true)
        } else if self.no_base_install_scripts {
            Some(false)
        } else {
            None
        }
    }
}

/// List the version first and hide timing diagnostics from standalone commands.
pub(crate) fn standalone_help(command: Command) -> Command {
    command
        .mut_arg("version", |argument| argument.display_order(0))
        .mut_arg("debug_timings", |argument| argument.hide(true))
}

#[cfg(test)]
#[path = "_tests_/grammar_tests.rs"]
mod grammar_tests;

#[cfg(test)]
#[path = "_tests_/skills_grammar_tests.rs"]
mod skills_grammar_tests;

#[cfg(test)]
#[path = "_tests_/connect_grammar_tests.rs"]
mod connect_grammar_tests;

#[cfg(all(test, unix))]
#[path = "_tests_/mcp_grammar_tests.rs"]
mod mcp_grammar_tests;
