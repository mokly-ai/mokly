//! Read the catalogue index and the documents of a running serve.

mod index;
mod origin;
mod reader;

pub use index::IndexError;
pub(crate) use index::decode_index;
pub use origin::{OriginError, ServeOrigin};
pub use reader::{ClientError, HttpServe, ServeError, ServeReader};

#[cfg(any(test, feature = "mock"))]
pub use reader::ServeReaderMock;
