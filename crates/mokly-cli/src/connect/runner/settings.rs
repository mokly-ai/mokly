//! Prepare the run's private paths and configure the runner from the checkout.

use std::ffi::OsStr;
use std::fs::Permissions;
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use mokly_platform::programs;
use runner_core::protocol::ids::{RootId, RunnerId};
use runner_core::{
    AgentProgram, AgentSettings, Error, RootSettings, RunnerSettings, Settings, UpdateSettings,
};
use tempfile::{Builder, TempDir};

use crate::connect::run::Prepared;

use super::gh_wrapper::{GhWrapper, GhWrapperError};
use super::helpers::launch_path;
use super::mcp::MOKLY_SERVER;

/// Find an agent executable to pass to the runner.
pub trait AgentLookup {
    /// Return the first executable on the absolute entries of PATH.
    fn find(&self, name: &str, path: &OsStr) -> Option<PathBuf>;
}

/// Look for an agent program on the supplied PATH.
pub struct PathAgent;

impl AgentLookup for PathAgent {
    fn find(&self, name: &str, path: &OsStr) -> Option<PathBuf> {
        programs::find(OsStr::new(name), path).ok()
    }
}

/// Paths used by one embedded runner across link reconnects and runner restarts.
pub struct RunnerInputs {
    /// Explicit Claude program, if available.
    pub claude: Option<PathBuf>,
    /// Explicit Codex program, if available.
    pub codex: Option<PathBuf>,
    /// Agent runner journal and matching driver storage.
    pub state_file: PathBuf,
    /// File with the Mokly MCP registration for this run.
    pub mcp_file: PathBuf,
    /// File with the environment additions of each agent process, when the
    /// `gh` wrapper of the run is ready.
    env_file: Option<PathBuf>,
    run_folder: TempDir,
}

impl RunnerInputs {
    /// Own the private runner state and MCP file for one Connect invocation.
    pub fn new(claude: Option<PathBuf>, codex: Option<PathBuf>) -> io::Result<Self> {
        let run_folder = Builder::new()
            .prefix("mokly-connect-")
            .permissions(Permissions::from_mode(0o700))
            .tempdir()?;
        Ok(Self {
            claude,
            codex,
            state_file: run_folder.path().join("runner-state.json"),
            mcp_file: run_folder.path().join("mcp.json"),
            env_file: None,
            run_folder,
        })
    }

    /// Write the `gh` wrapper of the agent processes into the run folder, for
    /// the real `gh` on `path`, the `PATH` of the command. Each runner start
    /// then gives the agent processes its environment file. With no real `gh`,
    /// nothing changes. On an error, the runner starts without the file.
    pub fn wrap_gh(
        &mut self,
        wrapper: &dyn GhWrapper,
        executable: &Path,
        path: &OsStr,
    ) -> Result<(), GhWrapperError> {
        self.env_file = wrapper.write(self.run_folder.path(), &launch_path(executable), path)?;
        Ok(())
    }

    /// Delete the private runner folder and return any file system error.
    pub(in crate::connect) fn delete(self) -> io::Result<()> {
        self.run_folder.close()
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
            codex: AgentProgram {
                path: inputs.codex.clone(),
            },
            env_file: inputs.env_file.clone(),
            mcp_file: registered.then(|| inputs.mcp_file.clone()),
            mcp_entries: if registered {
                vec![MOKLY_SERVER.to_owned()]
            } else {
                Vec::new()
            },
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
