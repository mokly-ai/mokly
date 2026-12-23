//! The tool set that the server calls, and what the tools share.

use std::fmt;
use std::marker::PhantomData;
use std::sync::Arc;

use mokly_model::build_state::BuildStateV1;
use mokly_model::public_index::CatalogueReadModel;
use serde::Deserializer;
use serde::de::value::MapAccessDeserializer;
use serde::de::{DeserializeOwned, MapAccess, Visitor};
use serde_json::Value;
use tokio::sync::Semaphore;

use crate::BoxFuture;
use crate::browser::BrowserCapture;
use crate::serve::{
    OriginError, ServeOrigin, ServeReader, decode_build_state, decode_detail, decode_index,
};
use mokly_model::detail_read::DetailFileRead;

use super::build_errors;
use super::describe_element;
use super::entries;
use super::entry_details;
use super::errors::ToolError;
use super::output::{Content, ToolOutput};
use super::rebuild_line;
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
                ToolName::EntryDetails => entry_details::details(&context, arguments).await,
                ToolName::RenderEntry => render::render(&context, arguments).await,
                ToolName::DescribeElement => describe_element::describe(&context, arguments).await,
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

    /// Read and decode the detail file of the family whose parent is
    /// `family`, for the call about `path`.
    pub(super) async fn detail(
        &self,
        origin: &ServeOrigin,
        family: &str,
        path: &str,
    ) -> Result<DetailFileRead, ToolError> {
        let body = match self.serve.detail(origin, family, path).await {
            Ok(body) => body,
            Err(source) => return Err(ToolError::Serve { source }),
        };
        match decode_detail(&body, path) {
            Ok(file) => Ok(file),
            Err(source) => Err(ToolError::Detail { source }),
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

    /// Add the newest rebuild line after a successful list or picture.
    pub(super) async fn append_rebuild_line(&self, origin: &ServeOrigin, output: &mut ToolOutput) {
        if let Ok(state) = self.build_state(origin).await
            && let Some(text) = rebuild_line::text(&state)
        {
            output.content.push(Content::Text { text });
        }
    }
}

/// Decode the argument object of a tool and refuse unknown names.
pub(super) fn arguments<T: DeserializeOwned>(
    tool: ToolName,
    arguments: Value,
) -> Result<T, ToolError> {
    match arguments.deserialize_map(ArgumentObject(PhantomData)) {
        Ok(value) => Ok(value),
        Err(source) => Err(ToolError::Arguments {
            tool: tool.as_str(),
            source,
        }),
    }
}

/// Require the object form before the tool's input type decodes the fields.
struct ArgumentObject<T>(PhantomData<T>);

impl<'de, T: DeserializeOwned> Visitor<'de> for ArgumentObject<T> {
    type Value = T;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an object")
    }

    fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<T, A::Error> {
        T::deserialize(MapAccessDeserializer::new(map))
    }
}

#[cfg(test)]
#[path = "_tests_/argument_tests.rs"]
mod argument_tests;
