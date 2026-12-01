//! Safe failure facts with no provider, sink or caller-controlled text.

use mkc_build_interface::error;
use mkc_build_interface::outcome::BuildOutcome;
use thiserror::Error;

/// Safe facts for infrastructure outcomes and cleanup warnings.
#[derive(Clone, Copy, Debug, Error)]
pub(crate) enum Failure {
    #[error("[mkc-build-sandbox/failure] invalid deployment identity")]
    Deployment,
    #[error("[mkc-build-sandbox/failure] credential overlaps process arguments")]
    CredentialInArgument,
    #[error("[mkc-build-sandbox/failure] sandbox create failed")]
    Create,
    #[error("[mkc-build-sandbox/failure] sandbox create could not be recovered")]
    Recovery,
    #[error("[mkc-build-sandbox/failure] sandbox destroy failed")]
    Destroy,
    #[error("[mkc-build-sandbox/failure] credential file write failed")]
    Write,
    #[error("[mkc-build-sandbox/failure] publish supervisor file write failed")]
    SupervisorWrite,
    #[error("[mkc-build-sandbox/failure] publish supervisor launch intent was not recorded")]
    SupervisorIntent,
    #[error("[mkc-build-sandbox/failure] publish supervisor failed to launch")]
    SupervisorLaunch,
    #[error("[mkc-build-sandbox/failure] publish supervisor heartbeat stopped")]
    SupervisorHeartbeat,
    #[error("[mkc-build-sandbox/failure] publish supervisor result could not be read")]
    SupervisorRecordRead,
    #[error(
        "[mkc-build-sandbox/failure] publish output reads stopped making progress after completion"
    )]
    SupervisorReadStalled,
    #[error("[mkc-build-sandbox/failure] log sink failed")]
    Sink,
    #[error("[mkc-build-sandbox/failure] log sink exhausted its delivery budget")]
    SinkBackpressure,
    #[error("[mkc-build-sandbox/failure] process transport failed")]
    Transport,
    #[error("[mkc-build-sandbox/failure] process consumer backpressure")]
    Backpressure,
    #[error("[mkc-build-sandbox/failure] Yarn version was not SemVer")]
    YarnVersion,
    #[error("[mkc-build-sandbox/failure] Tokio runtime is required")]
    Runtime,
}

impl Failure {
    pub(crate) fn outcome(self) -> BuildOutcome {
        BuildOutcome::Infrastructure(error::Error::internal(self).into_internal())
    }
}
