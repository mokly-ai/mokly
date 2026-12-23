//! Read the catalogue index, build state and documents of a running serve.

mod build_state;
mod detail;
mod index;
mod origin;
mod reader;

pub(crate) use build_state::{BuildStateError, decode_build_state};
pub use detail::DetailError;
pub(crate) use detail::decode_detail;
pub use index::IndexError;
pub(crate) use index::decode_index;
pub use origin::{OriginError, ServeOrigin};
pub use reader::{ClientError, HttpServe, ServeError, ServeReader};

#[cfg(any(test, feature = "mock"))]
pub use reader::ServeReaderMock;

/// The version that a response gives, or `none` when it gives no whole number.
fn version(received: &Option<u64>) -> String {
    received.map_or_else(|| "none".into(), |number| number.to_string())
}
