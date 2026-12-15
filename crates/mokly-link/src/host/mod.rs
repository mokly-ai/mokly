//! The host opens HTTP/2 channels and reads machine status.

mod connect;
mod link;
mod status;

pub use connect::{Host, HostConnection, HostError, LinkHost};
pub use link::{ChannelError, HostClose, HostLink};
pub use status::StatusLines;

#[cfg(any(test, feature = "mock"))]
pub use connect::HostMock;
#[cfg(any(test, feature = "mock"))]
pub use link::HostLinkMock;
