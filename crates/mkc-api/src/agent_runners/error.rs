//! Runner command errors that keep no command data.

#[derive(Debug, thiserror::Error)]
pub(super) enum Error {
    #[error("[mkc-api/agent_runners] cannot encode runner command")]
    EncodeCommand,
    #[error("[mkc-api/agent_runners] cannot seal runner command")]
    SealCommand,
    #[error("[mkc-api/agent_runners] store returned without the waiting command rows")]
    MissingQueueResult,
}
