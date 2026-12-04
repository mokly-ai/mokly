//! The machine dials the socket and serves HTTP/2 channels.

mod dial;
mod router;
mod serve;
mod status;

pub use dial::DialError;
pub use serve::{LinkCloser, LinkMachine, Machine, MachineHandler};
pub use status::StatusBoard;

#[cfg(any(test, feature = "mock"))]
pub use serve::{MachineHandlerMock, MachineMock};
