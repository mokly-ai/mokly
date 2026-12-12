//! Errors from routing screen requests.

use thiserror::Error;

/// A screen request could not reach the machine's serve process.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum ScreenError {
    /// No socket for the requested link is held by this replica.
    #[error("[mkc-session-host/replica] socket is not held by this replica")]
    NotHeld,
    /// The store has no routable online link under this ID.
    #[error("[mkc-session-host/replica] link is offline")]
    Offline,
    /// The owning replica has no address or could not answer the request.
    #[error("[mkc-session-host/replica] owning replica is unreachable")]
    Unreachable,
    /// The link's connection closed.
    #[error("[mkc-session-host/replica] socket closed")]
    Closed,
    /// The screen request could not be routed or sent to the machine.
    #[error("[mkc-session-host/replica] screen request failed")]
    Failed,
}
