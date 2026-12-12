//! The deepest cause of an error, for the text of a tool error.

use std::error::Error as StdError;

/// The text of the deepest cause of `error`, such as "Connection refused (os
/// error 111)" under the error of an HTTP client.
pub(crate) fn root_cause(error: &(dyn StdError + 'static)) -> String {
    let mut cause = error;
    while let Some(next) = cause.source() {
        cause = next;
    }
    cause.to_string()
}
