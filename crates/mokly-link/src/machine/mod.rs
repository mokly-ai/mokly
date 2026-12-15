//! The machine dials the socket and serves HTTP/2 channels.

mod body;
mod dial;
mod retry;
mod router;
mod runner;
mod serve;
mod status;

#[cfg(feature = "test-roots")]
mod test_roots;

pub use dial::DialError;
pub use retry::retry_after;
pub use serve::{LinkCloser, LinkMachine, Machine, MachineHandler};
pub use status::StatusBoard;

#[cfg(any(test, feature = "mock"))]
pub use serve::{MachineHandlerMock, MachineMock};
