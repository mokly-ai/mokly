//! Project WebSocket admission, access checks and socket lifetime.

pub(crate) mod access;
pub(crate) mod handler;
mod notice_scope;
mod socket;
mod writer;
