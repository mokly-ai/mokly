//! The tool set that the server calls, and what the tools share.

use std::sync::Arc;

use mokly_model::build_state::BuildStateV1;
use mokly_model::public_index::CatalogueReadModel;
use serde::de::DeserializeOwned;
use serde_json::Value;
use tokio::sync::Semaphore;

use crate::BoxFuture;
use crate::browser::BrowserCapture;
use crate::serve::{OriginError, ServeOrigin, ServeReader, decode_build_state, decode_index};

use super::build_errors;
use super::entries;
use super::errors::ToolError;
use super::output::{Content, ToolOutput};
use super::render;
use super::schema::ToolName;

/// The pictures that run at the same time. Later calls wait.
const PICTURES: usize = 2;

/// Runs the tool calls of the server.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ToolsMock))]
pub trait Tools: Send + Sync {
    /// Run one call with its arguments. The future owns what it needs, so that
    /// it runs beside other calls. A drop of the future stops the call.
    fn call(&self, tool: ToolName, arguments: Value) -> BoxFuture<'static, ToolOutput>;
}

/// The tools of a running serve.
pub struct McpTools {
    context: Arc<Context>,
}

/// What the tool calls share.
pub(super) struct Context {
    pub(super) origin: Result<ServeOrigin, OriginError>,
    pub(super) serve: Arc<dyn ServeReader>,
    pub(super) capture: Arc<dyn BrowserCapture>,
    pub(super) pictures: Semaphore,
}

impl McpTools {
    /// Read serve at `origin` with `serve`, and make the pictures with
    /// `capture`. Without a valid origin, each call gives the origin error.
    pub fn new(
        origin: Result<ServeOrigin, OriginError>,
        serve: Arc<dyn ServeReader>,
        capture: Arc<dyn BrowserCapture>,
    ) -> Self {
        Self {
            context: Arc::new(Context {
                origin,
                serve,
                capture,
                pictures: Semaphore::new(PICTURES),
            }),
        }
    }
}

impl Tools for McpTools {
    fn call(&self, tool: ToolName, arguments: Value) -> BoxFuture<'static, ToolOutput> {
        let context = self.context.clone();
        Box::pin(async move {
            let result = match tool {
                ToolName::ListEntries => entries::list(&context, arguments).await,
                ToolName::RenderEntry => render::render(&context, arguments).await,
                ToolName::BuildErrors => build_errors::run(&context, arguments).await,
            };
            match result {
                Ok(output) => output,
                Err(error) => ToolOutput::error(error.message()),
            }
        })
    }
}

impl Context {
    /// The origin of serve, or the error that each call gives.
    pub(super) fn origin(&self) -> Result<&ServeOrigin, ToolError> {
        match &self.origin {
            Ok(origin) => Ok(origin),
            Err(source) => Err(ToolError::Origin { source: *source }),
        }
    }

    /// Read and decode the catalogue index of serve.
    pub(super) async fn index(
        &self,
        origin: &ServeOrigin,
    ) -> Result<CatalogueReadModel, ToolError> {
        let body = match self.serve.index(origin).await {
            Ok(body) => body,
            Err(source) => return Err(ToolError::Serve { source }),
        };
        match decode_index(&body) {
            Ok(index) => Ok(index),
            Err(source) => Err(ToolError::Index { source }),
        }
    }

    /// Read and decode the build state of serve.
    pub(super) async fn build_state(
        &self,
        origin: &ServeOrigin,
    ) -> Result<BuildStateV1, ToolError> {
        let body = match self.serve.build_state(origin).await {
            Ok(body) => body,
            Err(source) => return Err(ToolError::Serve { source }),
        };
        match decode_build_state(&body) {
            Ok(state) => Ok(state),
            Err(source) => Err(ToolError::BuildState { source }),
        }
    }

    /// Add the failed rebuild line after a successful list or picture.
    pub(super) async fn append_failed_rebuild(
        &self,
        origin: &ServeOrigin,
        output: &mut ToolOutput,
    ) {
        let Some(failure) = self
            .build_state(origin)
            .await
            .ok()
            .and_then(|state| state.failed_rebuild)
        else {
            return;
        };
        let number = failure.number;
        let mut text = format!(
            "Serve's newest rebuild {number} failed, so this shows the last good catalogue. Call build_errors for each error."
        );
        if let Some(diagnostic) = failure.diagnostics.first() {
            text.push_str(" The first error: ");
            text.push_str(diagnostic.text.lines().next().unwrap_or_default());
        }
        output.content.push(Content::Text { text });
    }
}

/// Decode the arguments of a tool. An unknown argument name is refused.
pub(super) fn arguments<T: DeserializeOwned>(
    tool: ToolName,
    arguments: Value,
) -> Result<T, ToolError> {
    match serde_json::from_value(arguments) {
        Ok(value) => Ok(value),
        Err(source) => Err(ToolError::Arguments {
            tool: tool.as_str(),
            source,
        }),
    }
}
