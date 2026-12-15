//! The document as pretty JSON, as `cargo xtask openapi` commits it to `docs/api/openapi.json`.

use std::io::Write;
use std::result;

use internal_error::InternalError;
use utoipa::OpenApi;

use super::document::ApiDoc;

/// Failures to serialize or write the document.
#[derive(Debug, thiserror::Error, internal_error::ErrorContract)]
pub enum Error {
    /// The document could not be serialized or written.
    #[error("[mkc-api-contract/openapi/writer] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// Result of writing the document.
pub type Result<T> = result::Result<T, Error>;

/// Write the complete document to `output` as pretty JSON with one final newline.
pub fn write(output: &mut dyn Write) -> Result<()> {
    let document = ApiDoc::openapi()
        .to_pretty_json()
        .context("serialize OpenAPI document")?;
    writeln!(output, "{document}").context("write OpenAPI document")
}
