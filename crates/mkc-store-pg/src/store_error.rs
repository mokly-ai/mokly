//! Log a store failure once and convert it to the opaque error of a caller.
//!
//! The store adapters of the `agent-runner` libraries return opaque errors
//! that carry no detail. Each adapter logs the cause of a store failure once
//! with this helper. The log holds the static operation name and the safe
//! chain of the error, by the rule of the build worker's reasons: only fixed
//! error text. The chain holds the fixed context of each frame, such as
//! `insert runner receipt`, and the text of each source error. The text of a
//! database error is its primary message, which names tables and
//! constraints, while the row values stay in its detail, which the chain
//! leaves out. Never pass the error of a credential decode or of a secret
//! open to this helper, because such an error can quote its input.

use std::result;

use mkc_store_interface::error::{Error, Result};

/// Log the safe chain of a failed store result, then return `opaque` for it.
///
/// A success passes through unchanged and logs nothing.
pub fn log_and_convert<T, O>(
    operation: &'static str,
    result: Result<T>,
    opaque: O,
) -> result::Result<T, O> {
    match result {
        Ok(value) => Ok(value),
        Err(error) => {
            tracing::error!(
                operation,
                error = %safe_chain(&error),
                "store operation failed"
            );
            Err(opaque)
        }
    }
}

/// The context of each frame, outermost first, then the text of each source
/// error, joined with `: `.
fn safe_chain(error: &Error) -> String {
    match error {
        Error::SlugTaken => error.to_string(),
        Error::Internal(error) => error
            .context_frames()
            .iter()
            .rev()
            .map(|frame| frame.message().to_owned())
            .chain(error.source_chain().map(ToString::to_string))
            .collect::<Vec<_>>()
            .join(": "),
    }
}
