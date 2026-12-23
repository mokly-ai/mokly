//! Prepare the run's private paths and configure the runner from the checkout.

use std::ffi::OsStr;
use std::fs::{self, DirBuilder, Permissions};
use std::io;
use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
use std::path::{Path, PathBuf};

use mokly_platform::programs;
use runner_core::protocol::ids::{RootId, RunnerId};
use runner_core::{
    AgentProgram, AgentSettings, Error, FileSettings, RootSettings, RunnerSettings, Settings,
    UpdateSettings,
};
use tempfile::{Builder, TempDir};

use crate::connect::run::Prepared;

use super::gh_wrapper::{GhWrapper, GhWrapperError};
use super::helpers::launch_path;
use super::mcp::MOKLY_SERVER;

/// Find the Claude executable to pass to the runner.
pub trait ClaudeLookup {
    /// Return the first executable on the absolute entries of PATH.
    fn find(&self, path: &OsStr) -> Option<PathBuf>;
}

/// Look for Claude on the supplied PATH.
pub struct PathClaude;

impl ClaudeLookup for PathClaude {
    fn find(&self, path: &OsStr) -> Option<PathBuf> {
        programs::find(OsStr::new("claude"), path).ok()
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
    attachments_dir: PathBuf,
    /// File with the environment additions of each agent process, when the
    /// `gh` wrapper of the run is ready.
    env_file: Option<PathBuf>,
    run_folder: TempDir,
}

impl RunnerInputs {
    /// Prepare the private runner paths outside the physical checkout root.
    pub fn new(claude: Option<PathBuf>, checkout_root: &Path) -> io::Result<Self> {
        let run_folder = Self::create_run_folder(checkout_root)?;
        let attachments_dir = run_folder.path().join("attachments");
        DirBuilder::new().mode(0o700).create(&attachments_dir)?;
        fs::set_permissions(&attachments_dir, Permissions::from_mode(0o700))?;
        Ok(Self {
            claude,
            state_file: run_folder.path().join("runner-state.json"),
            mcp_file: run_folder.path().join("mcp.json"),
            attachments_dir,
            env_file: None,
            run_folder,
        })
    }

    fn create_run_folder(checkout_root: &Path) -> io::Result<TempDir> {
        let mut builder = Builder::new();
        builder
            .prefix("mokly-connect-")
            .permissions(Permissions::from_mode(0o700));
        let preferred = tempfile::env::temp_dir();
        let preferred = if preferred.as_os_str().is_empty() {
            Path::new(".")
        } else {
            preferred.as_path()
        }
        .canonicalize()?;
        if !preferred.starts_with(checkout_root) {
            return builder.tempdir_in(preferred);
        }

        for fallback in ["/tmp", "/var/tmp"] {
            if let Ok(root) = fs::canonicalize(fallback)
                && !root.starts_with(checkout_root)
                && let Ok(folder) = builder.tempdir_in(root)
            {
                return Ok(folder);
            }
        }
        Err(io::Error::other(
            "could not create a temporary folder outside the checkout",
        ))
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
        self.env_file =
            wrapper.write(self.run_folder.path(), &self.launch_path(executable), path)?;
        Ok(())
    }

    /// Give the path that the agent processes use to start `executable`.
    pub(super) fn launch_path(&self, executable: &Path) -> PathBuf {
        launch_path(executable, self.run_folder.path())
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
            env_file: inputs.env_file.clone(),
            mcp_file: registered.then(|| inputs.mcp_file.clone()),
            mcp_entries: if registered {
                vec![MOKLY_SERVER.to_owned()]
            } else {
                Vec::new()
            },
            ..AgentSettings::default()
        },
        files: FileSettings {
            context_folder: false,
            attachments_dir: Some(inputs.attachments_dir.clone()),
        },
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
