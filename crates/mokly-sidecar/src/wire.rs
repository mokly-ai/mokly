//! Request, response and event envelopes.

use std::collections::BTreeMap;

use mokly_model::bounded_json;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use serde_json::value::RawValue;
use ts_rs::TS;

use crate::bundle_reply::BundleReply;
use crate::client_origins::Origins;
use crate::definitions::Definitions;
use crate::error::{Error, ProtocolError, RemoteCode, Result};
use crate::failed_lookups::{FailedLookups, PostcssRepairs};
use crate::methods::Call;
use crate::operations::Operation;
use crate::postcss_failure::PostcssFailure;
use crate::results;
use crate::storybook::{MainLoad, ReadStorybookReply};

/// A client request; params are present even for no-argument methods.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct Request {
    /// Request identity repeated in the response.
    pub id: u64,
    /// Method and its structured params.
    #[serde(flatten)]
    pub call: Call,
    /// The sidecar drops console and output writes until it replies; only warm-up calls set it.
    #[serde(default, skip_serializing_if = "loud")]
    #[ts(optional, as = "Option<bool>")]
    pub quiet: bool,
}

fn loud(quiet: &bool) -> bool {
    !quiet
}

/// Structured remote failure.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct RemoteError {
    /// Protocol error category.
    pub code: RemoteCode,
    /// Safe detail, with entry or module attribution.
    pub message: String,
    /// Structured consumer PostCSS failure, only for processCss.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub postcss: Option<PostcssFailure>,
    /// The files whose change can repair a failed bundle or processCss request.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub lookups: Option<FailedLookups>,
    /// The folders that the plugins of a failed processCss request reported.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<results::Dependency>>")]
    pub folders: Vec<results::Dependency>,
    /// The state at the end of a failed Vite request of each file that changed while it ran and
    /// that Vite or a plugin can keep in memory.
    #[serde(
        rename = "changedLayouts",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub changed_layouts: BTreeMap<String, Option<String>>,
    /// The repository files that Node loaded for a failed render of a base, as a failed story gives
    /// them.
    #[serde(
        rename = "repositoryLoads",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub repository_loads: BTreeMap<String, String>,
}

/// Exactly one response outcome; raw JSON is decoded using the pending method.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(untagged)]
pub enum Response {
    /// A successful method result.
    Success {
        /// Request identity.
        id: u64,
        /// JSON boundary decoded immediately by decode_result.
        #[ts(as = "serde_json::Value")]
        result: Box<RawValue>,
    },
    /// A failed method result.
    Failure {
        /// Request identity.
        id: u64,
        /// Structured remote failure.
        error: RemoteError,
    },
}

/// Asynchronous sidecar diagnostics, without request ids.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(tag = "event", content = "params", rename_all = "camelCase")]
pub enum Event {
    /// An operation performed by the worker process.
    Operation {
        /// Actual operation, emitted before compilation or at worker lifecycle boundaries.
        operation: Operation,
        /// Sidecar process identity.
        pid: u32,
    },
    /// Consumer or sidecar diagnostic output.
    Diagnostic {
        /// Diagnostic text forwarded through the terminal reporter.
        message: String,
    },
    /// The files of one load of `main.*`.
    MainLoad(MainLoad),
}

/// One inbound client frame; requests from the peer are invalid.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(untagged)]
pub enum Frame {
    /// A response to the outstanding request.
    Response(Response),
    /// An asynchronous event.
    Event(Event),
}

/// Fully decoded result of the corresponding request method.
#[derive(Clone, Debug, TS)]
#[ts(untagged)]
pub enum MethodResult {
    /// Hello package version.
    Hello(results::Hello),
    /// The discovery outcome for a Storybook main file.
    Storybook(ReadStorybookReply),
    /// Bundle generation and module graph.
    Bundle(Box<results::Bundle>),
    /// Exported definitions.
    Definitions(Definitions),
    /// Fragment render.
    Render(results::Render),
    /// Story fragment or failure in the story's own work.
    StoryRender(results::StoryRender),
    /// Complete page render.
    Page(results::Page),
    /// Consumer stylesheet transformation.
    Css(results::Css),
    /// Vite inline stylesheet transformation.
    ViteCss(results::ViteCss),
    /// No return value.
    Empty,
}

impl MethodResult {
    /// Whether the reply contains rendered markup.
    pub(crate) fn is_successful_render(&self) -> bool {
        match self {
            Self::Render(_)
            | Self::StoryRender(results::StoryRender::Rendered(_))
            | Self::Page(_) => true,
            Self::Hello(_)
            | Self::Storybook(_)
            | Self::Bundle(_)
            | Self::Definitions(_)
            | Self::StoryRender(results::StoryRender::Failed { .. })
            | Self::Css(_)
            | Self::ViteCss(_)
            | Self::Empty => false,
        }
    }
}

impl Response {
    fn payload(self) -> Result<Box<RawValue>> {
        match self {
            Self::Failure {
                error:
                    RemoteError {
                        postcss: Some(source),
                        lookups,
                        folders,
                        ..
                    },
                ..
            } => Err(Error::Postcss {
                source,
                repairs: Box::new(PostcssRepairs {
                    files: lookups.unwrap_or_default(),
                    folders,
                }),
            }),
            Self::Failure { error, .. } => Err(Error::Remote {
                code: error.code,
                message: error.message,
                lookups: error.lookups,
                changed_layouts: error.changed_layouts,
                repository_loads: error.repository_loads,
            }),
            Self::Success { result, .. } => Ok(result),
        }
    }

    /// Decode the result selected by the pending request method.
    ///
    /// A bundle result is a full or short reply. A short reply resolves to the
    /// storage of a restore that the same process loaded.
    pub(crate) fn decode_result(
        self,
        request: &Request,
        origins: &Origins,
    ) -> Result<MethodResult> {
        let result = self.payload()?;
        match &request.call {
            Call::Hello(_) => Ok(MethodResult::Hello(decode(&result)?)),
            Call::ReadStorybook(_) => Ok(MethodResult::Storybook(decode(&result)?)),
            Call::Bundle(_) => Ok(MethodResult::Bundle(origins.resolve(decode::<
                BundleReply,
            >(
                &result
            )?)?)),
            Call::Describe(_) => Ok(MethodResult::Definitions(decode(&result)?)),
            Call::RenderScreen(_) | Call::RenderComponent(_) => {
                Ok(MethodResult::Render(decode(&result)?))
            }
            Call::RenderStory(_) => Ok(MethodResult::StoryRender(decode(&result)?)),
            Call::RenderPage(_) => Ok(MethodResult::Page(decode(&result)?)),
            Call::ProcessCss(_) => Ok(MethodResult::Css(decode(&result)?)),
            Call::TransformViteCss(_) => Ok(MethodResult::ViteCss(decode(&result)?)),
            Call::CssModules(_)
            | Call::RestoreGeneration(_)
            | Call::Bindings(_)
            | Call::PrepareContext(_)
            | Call::DisposeContext(_)
            | Call::Dispose(_)
            | Call::Shutdown(_) => Ok(MethodResult::Empty),
        }
    }
}

/// Keep legacy last-key decoding on the exceptional typed-decode path.
fn decode<T: DeserializeOwned>(value: &RawValue) -> Result<T> {
    let bytes = value.get().as_bytes();
    let decoded = bounded_json::from_slice(bytes)
        .or_else(|_| bounded_json::from_slice::<Value>(bytes).and_then(serde_json::from_value));
    match decoded {
        Ok(value) => Ok(value),
        Err(source) => Err(Error::Protocol(ProtocolError::Json { source })),
    }
}

#[cfg(test)]
#[path = "_tests_/wire_tests.rs"]
mod wire_tests;

#[cfg(test)]
#[path = "_tests_/wire_props_decode_tests.rs"]
mod wire_props_decode_tests;

#[cfg(test)]
#[path = "_tests_/definition_tests.rs"]
mod definition_tests;

#[cfg(test)]
#[path = "_tests_/plan_wire_tests.rs"]
mod plan_wire_tests;
