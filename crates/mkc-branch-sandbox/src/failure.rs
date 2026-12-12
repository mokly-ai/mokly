//! Fixed internal failure facts that hold no provider or caller text.

use thiserror::Error;

/// The source of an [`crate::error::Error::Internal`] of this crate.
#[derive(Clone, Copy, Debug, Error)]
pub(crate) enum Failure {
    #[error("[mkc-branch-sandbox/failure] invalid deployment identity")]
    Deployment,
    #[error("[mkc-branch-sandbox/failure] sandbox create failed")]
    Create,
    #[error("[mkc-branch-sandbox/failure] sandbox create recovery failed")]
    Recovery,
    #[error("[mkc-branch-sandbox/failure] sandbox resume failed")]
    Resume,
    #[error("[mkc-branch-sandbox/failure] sandbox resume left the sandbox paused")]
    ResumedPaused,
    #[error("[mkc-branch-sandbox/failure] sandbox pause failed")]
    Pause,
    #[error("[mkc-branch-sandbox/failure] sandbox inspection failed")]
    Inspect,
    #[error("[mkc-branch-sandbox/failure] sandbox destroy failed")]
    Destroy,
    #[error("[mkc-branch-sandbox/failure] sandbox inventory failed")]
    Inventory,
}
