//! The failures of a tool call and the text that each one gives the agent.

use thiserror::Error;

use crate::browser::CaptureError;
use crate::serve::{BuildStateError, DetailError, IndexError, OriginError, ServeError};

use super::view::ChoiceError;

/// Why a tool call failed.
#[derive(Debug, Error)]
pub(super) enum ToolError {
    /// The arguments do not have the shape of the tool.
    #[error("[mokly-mcp/tools] the arguments of {tool} are not valid")]
    Arguments {
        tool: &'static str,
        source: serde_json::Error,
    },
    /// `MOKLY_SERVE_ORIGIN` names no origin.
    #[error("[mokly-mcp/tools] MOKLY_SERVE_ORIGIN names no origin")]
    Origin { source: OriginError },
    /// A read of serve failed.
    #[error("[mokly-mcp/tools] serve could not be read")]
    Serve { source: ServeError },
    /// The index of serve cannot be read.
    #[error("[mokly-mcp/tools] the index of serve cannot be read")]
    Index { source: IndexError },
    /// The detail file of an entry cannot be read.
    #[error("[mokly-mcp/tools] the detail file cannot be read")]
    Detail { source: DetailError },
    /// A use case has no step at the index of the description.
    #[error("[mokly-mcp/tools] {path} has no such step")]
    NoStep {
        path: String,
        step: Option<usize>,
        steps: Vec<String>,
    },
    /// No element of the view matches the description.
    #[error("[mokly-mcp/tools] no element of {path} matches the description")]
    NoElement { path: String },
    /// The build state of serve cannot be read.
    #[error("[mokly-mcp/tools] the build state of serve cannot be read")]
    BuildState { source: BuildStateError },
    /// Serve answered only 503 until the limit.
    #[error("[mokly-mcp/tools] serve was not ready before the limit")]
    BuildStateNotReady,
    /// The build errors could not be encoded.
    #[error("[mokly-mcp/tools] the build errors could not be encoded")]
    BuildErrorsEncode { source: serde_json::Error },
    /// The entry has no view to render.
    #[error("[mokly-mcp/tools] the entry has no view to render")]
    Choice { source: ChoiceError },
    /// Serve answered the document with a status other than 200, to the
    /// server or to the browser of the picture.
    #[error("[mokly-mcp/tools] serve answered {status} for the document of {path}")]
    Document { path: String, status: u16 },
    /// The picture failed.
    #[error("[mokly-mcp/tools] the picture failed")]
    Capture { source: CaptureError },
    /// The picture, with each retry, passed its limit of 120 seconds.
    #[error("[mokly-mcp/tools] the picture passed its limit")]
    TimedOut,
    /// The entry list could not be encoded.
    #[error("[mokly-mcp/tools] the entry list could not be encoded")]
    Encode { source: serde_json::Error },
}

impl ToolError {
    /// The text of the tool error.
    pub(super) fn message(&self) -> String {
        match self {
            Self::Arguments { tool, source } => {
                format!("The arguments of {tool} are not valid: {source}.")
            }
            Self::Origin { source } => source.message().into(),
            Self::Serve { source } => source.message(),
            Self::Index { source } => source.message(),
            Self::Detail { source } => source.message(),
            Self::NoStep { path, step, steps } => format!(
                "{path} {}. Its steps by stepIndex from 0: {}.",
                step.map_or_else(
                    || "is a use case, so give the stepIndex of one of its steps".to_owned(),
                    |step| format!("has no step {step}")
                ),
                steps.join(", ")
            ),
            Self::NoElement { path } => format!(
                "No element of {path} matches this description now. The page changed since it was described. Call render_entry."
            ),
            Self::BuildState { source } => source.message(),
            Self::BuildStateNotReady => "Serve was not ready in 60 seconds.".into(),
            Self::BuildErrorsEncode { source } => {
                format!("The build errors could not be written: {source}.")
            }
            Self::Choice { source } => source.message(),
            Self::Document { path, status: 404 } => format!(
                "Serve has no document for {path} now. The catalogue changed while the picture was made. Try again."
            ),
            Self::Document { path, status: 500 } => format!(
                "Serve could not render {path}. Serve shows the cause only on its terminal. To see it, run npx mokly build --strict --no-changes --out {{folder}}, with a folder that Git ignores."
            ),
            Self::Document { path, status } => {
                format!("Serve answered {status} for the document of {path}.")
            }
            Self::Capture { source } => source.message(),
            Self::TimedOut => "The browser did not finish the picture in 120 seconds.".into(),
            Self::Encode { source } => format!("The entry list could not be written: {source}."),
        }
    }
}
