//! Prepare the run's private paths and configure the runner from the checkout.

use std::env;
use std::fs::Permissions;
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use runner_core::protocol::ids::{RootId, RunnerId};
use runner_core::{
    AgentProgram, AgentSettings, Error, RootSettings, RunnerSettings, Settings, UpdateSettings,
};
use rustix::fs::{Access, access};
use tempfile::{Builder, TempDir};

use crate::connect::run::Prepared;

use super::mcp::MOKLY_SERVER;

/// Find the Claude executable to pass to the runner.
pub trait ClaudeLookup {
    /// Return the first executable on the absolute entries of PATH.
    fn find(&self) -> Option<PathBuf>;
}

/// Look for Claude in the command's process environment.
pub struct PathClaude;

impl ClaudeLookup for PathClaude {
    fn find(&self) -> Option<PathBuf> {
        env::split_paths(&env::var_os("PATH")?)
            .filter(|directory| directory.is_absolute())
            .map(|directory| directory.join("claude"))
            .find(|program| program.is_file() && access(program, Access::EXEC_OK).is_ok())
    }
}

/// Paths used by one embedded runner across link reconnects and runner restarts.
pub struct RunnerInputs {
    /// Explicit Claude program, if available.
    pub claude: Option<PathBuf>,
    /// Agent runner journal and matching driver storage.
    pub state_file: PathBuf,
    /// File with the Mokly MCP registration for this run.
    pub mcp_file: PathBuf,
    _run_folder: TempDir,
}

impl RunnerInputs {
    /// Use persistent state only when the machine identifier was persisted.
    pub fn new(
        state_folder: Option<&Path>,
        checkout_id: &str,
        claude: Option<PathBuf>,
    ) -> io::Result<Self> {
        let run_folder = Builder::new()
            .prefix("mokly-connect-")
            .permissions(Permissions::from_mode(0o700))
            .tempdir()?;
        let state_file = match state_folder {
            Some(folder) => folder.join("runner").join(checkout_id).join("state.json"),
            None => run_folder.path().join("runner-state.json"),
        };
        Ok(Self {
            claude,
            state_file,
            mcp_file: run_folder.path().join("mcp.json"),
            _run_folder: run_folder,
        })
    }
}

/// Configure the runner from the prepared checkout and the available registration.
pub(super) fn settings(
    prepared: &Prepared,
    inputs: &RunnerInputs,
    registered: bool,
) -> Result<Settings, Error> {
    Ok(Settings {
        runner: RunnerSettings {
            id: RunnerId::new(prepared.checkout_id.clone())?,
            state_file: inputs.state_file.clone(),
        },
        connection: Default::default(),
        roots: vec![RootSettings {
            id: RootId::new("checkout")?,
            path: prepared.checkout.root.clone(),
            base_branch: None,
        }],
        agents: AgentSettings {
            claude: AgentProgram {
                path: inputs.claude.clone(),
            },
            mcp_file: registered.then(|| inputs.mcp_file.clone()),
            mcp_entries: if registered {
                vec![MOKLY_SERVER.to_owned()]
            } else {
                Vec::new()
            },
            ..AgentSettings::default()
        },
        files: Default::default(),
        boat: Default::default(),
        stats: Default::default(),
        ports: Default::default(),
        skills: Default::default(),
        org_skills: Default::default(),
        update: UpdateSettings {
            enabled: false,
            ..UpdateSettings::default()
        },
    })
}
