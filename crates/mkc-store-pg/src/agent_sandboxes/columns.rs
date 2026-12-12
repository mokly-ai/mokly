//! The text columns of sandbox records and session events, and their typed values.

use mkc_store_interface::agent_sandboxes::{
    BranchSandboxSetup, BranchSandboxState, SandboxEndCause, SandboxJobKind,
};
use mkc_store_interface::error::{Error, Result};

/// A stored sandbox value outside the columns' checks.
#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/agent_sandboxes] inconsistent sandbox record")]
pub(crate) struct InvalidSandbox;

pub(crate) fn state(value: &str) -> Result<BranchSandboxState> {
    Ok(match value {
        "starting" => BranchSandboxState::Starting,
        "running" => BranchSandboxState::Running,
        "paused" => BranchSandboxState::Paused,
        "ended" => BranchSandboxState::Ended,
        _ => return Err(Error::internal(InvalidSandbox)),
    })
}

pub(super) fn setup_column(setup: BranchSandboxSetup) -> &'static str {
    match setup {
        BranchSandboxSetup::Cloning => "cloning",
        BranchSandboxSetup::StartingScreens => "starting-screens",
        BranchSandboxSetup::Installing => "installing",
        BranchSandboxSetup::Done => "done",
    }
}

pub(crate) fn setup(value: &str) -> Result<BranchSandboxSetup> {
    Ok(match value {
        "cloning" => BranchSandboxSetup::Cloning,
        "starting-screens" => BranchSandboxSetup::StartingScreens,
        "installing" => BranchSandboxSetup::Installing,
        "done" => BranchSandboxSetup::Done,
        _ => return Err(Error::internal(InvalidSandbox)),
    })
}

pub(crate) fn cause_column(cause: SandboxEndCause) -> &'static str {
    match cause {
        SandboxEndCause::Lost => "lost",
        SandboxEndCause::StartBranchMissing => "start-branch-missing",
        SandboxEndCause::CloneFailed => "clone-failed",
        SandboxEndCause::StartFailed => "start-failed",
        SandboxEndCause::NoRepository => "no-repository",
        SandboxEndCause::RepositoryNotSelected => "repository-not-selected",
        SandboxEndCause::InstallationMissing => "installation-missing",
        SandboxEndCause::InstallationSuspended => "installation-suspended",
        SandboxEndCause::InstallationDisconnected => "installation-disconnected",
        SandboxEndCause::InstallationElsewhere => "installation-elsewhere",
    }
}

pub(crate) fn cause(value: &str) -> Result<SandboxEndCause> {
    Ok(match value {
        "lost" => SandboxEndCause::Lost,
        "start-branch-missing" => SandboxEndCause::StartBranchMissing,
        "clone-failed" => SandboxEndCause::CloneFailed,
        "start-failed" => SandboxEndCause::StartFailed,
        "no-repository" => SandboxEndCause::NoRepository,
        "repository-not-selected" => SandboxEndCause::RepositoryNotSelected,
        "installation-missing" => SandboxEndCause::InstallationMissing,
        "installation-suspended" => SandboxEndCause::InstallationSuspended,
        "installation-disconnected" => SandboxEndCause::InstallationDisconnected,
        "installation-elsewhere" => SandboxEndCause::InstallationElsewhere,
        _ => return Err(Error::internal(InvalidSandbox)),
    })
}

pub(super) fn job(value: &str) -> Result<SandboxJobKind> {
    Ok(match value {
        "create" => SandboxJobKind::Create,
        "resume" => SandboxJobKind::Resume,
        "pause" => SandboxJobKind::Pause,
        "destroy" => SandboxJobKind::Destroy,
        _ => return Err(Error::internal(InvalidSandbox)),
    })
}
