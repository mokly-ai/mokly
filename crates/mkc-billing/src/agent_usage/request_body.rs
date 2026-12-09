//! Read the price inputs of a Claude Messages request from its JSON body.
//!
//! The reader counts as it parses and keeps no list of messages, blocks or
//! tools. Its memory is the nesting depth of the body and one copy of the
//! longest string or key with an escape, which `serde_json` decodes, so the
//! size limit of the body bounds it.
//!
//! The reader names each top-level field and each message field that it
//! takes, and a body with any other is unreadable, because such a field can
//! change what the provider bills. It counts the images and the bytes of
//! their inline data, marks an input whose tokens the body does not bound,
//! such as a PDF or a block type that it does not name, and keeps the first
//! input that starts paid work at the provider.

use serde::Deserialize;
use serde::de::{Deserializer, IgnoredAny};

use super::request_body_blocks::Content;
use super::request_body_read::{Counted, SumVisitor};
use super::request_body_tools::{ContextManagement, Servers, Tools};
use super::request_cost::UnboundedRequest;

/// The fields of a request. Each field that the reader skips changes no
/// price input and starts no paid work.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct MessagesRequest {
    pub(super) model: String,
    pub(super) max_tokens: u64,
    #[serde(default)]
    pub(super) speed: Option<String>,
    #[serde(default)]
    pub(super) inference_geo: Option<String>,
    #[serde(default)]
    system: Option<Content>,
    messages: Messages,
    #[serde(default)]
    tools: Option<Tools>,
    #[serde(default)]
    mcp_servers: Option<Servers>,
    #[serde(default)]
    container: Option<IgnoredAny>,
    #[serde(default)]
    context_management: Option<ContextManagement>,
    #[serde(default, rename = "metadata")]
    _metadata: Option<IgnoredAny>,
    #[serde(default, rename = "stream")]
    _stream: Option<IgnoredAny>,
    #[serde(default, rename = "thinking")]
    _thinking: Option<IgnoredAny>,
    #[serde(default, rename = "output_config")]
    _output_config: Option<IgnoredAny>,
    #[serde(default, rename = "tool_choice")]
    _tool_choice: Option<IgnoredAny>,
    #[serde(default, rename = "cache_control")]
    _cache_control: Option<IgnoredAny>,
    #[serde(default, rename = "stop_sequences")]
    _stop_sequences: Option<IgnoredAny>,
    #[serde(default, rename = "temperature")]
    _temperature: Option<IgnoredAny>,
    #[serde(default, rename = "top_p")]
    _top_p: Option<IgnoredAny>,
    #[serde(default, rename = "top_k")]
    _top_k: Option<IgnoredAny>,
}

impl MessagesRequest {
    /// The content of the request, or the first input that starts paid work
    /// at the provider.
    pub(super) fn scan(&self) -> Result<Scan, UnboundedRequest> {
        if self.mcp_servers.as_ref().is_some_and(|servers| servers.0) {
            return Err(UnboundedRequest::McpServer);
        }
        if self.container.is_some() {
            return Err(UnboundedRequest::Container);
        }
        if self.tools.as_ref().is_some_and(|tools| tools.0) {
            return Err(UnboundedRequest::ProviderTool);
        }
        if self
            .context_management
            .as_ref()
            .is_some_and(ContextManagement::runs_a_pass)
        {
            return Err(UnboundedRequest::Compaction);
        }
        let mut scan = self.system.map_or_else(Scan::default, |system| system.0);
        scan.add(self.messages.0);
        scan.refusal.map_or(Ok(scan), Err)
    }
}

/// The images of a request, the bytes of their inline data, whether an input
/// has tokens that the body does not bound, and the first input that starts
/// paid work.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Scan {
    /// Image blocks, whatever their source.
    pub(super) images: u64,
    /// Bytes of the inline data of those images, in the body.
    pub(super) image_data_bytes: u64,
    /// Whether an input has tokens that the body does not bound, such as a
    /// PDF, a document from a URL or a file, or a block that the reader does
    /// not name.
    pub(super) unbounded_input: bool,
    /// The first input that starts paid work at the provider.
    refusal: Option<UnboundedRequest>,
}

impl Scan {
    /// Add `other` to this total. The first refusal stays.
    pub(super) fn add(&mut self, other: Self) {
        self.images = self.images.saturating_add(other.images);
        self.image_data_bytes = self.image_data_bytes.saturating_add(other.image_data_bytes);
        self.unbounded_input |= other.unbounded_input;
        self.refusal = self.refusal.or(other.refusal);
    }

    /// An image with `data_bytes` of inline data.
    pub(super) fn image(data_bytes: u64) -> Self {
        Self {
            images: 1,
            image_data_bytes: data_bytes,
            ..Self::default()
        }
    }

    /// An input whose tokens the body does not bound.
    pub(super) fn unbounded_input() -> Self {
        Self {
            unbounded_input: true,
            ..Self::default()
        }
    }

    /// An input that starts paid work at the provider.
    pub(super) fn refused(cause: UnboundedRequest) -> Self {
        Self {
            refusal: Some(cause),
            ..Self::default()
        }
    }
}

/// The messages of a request, counted as they are read.
struct Messages(Scan);

impl<'de> Deserialize<'de> for Messages {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer
            .deserialize_seq(SumVisitor::<Message>::new("a list of messages"))
            .map(Self)
    }
}

/// One message. A system message of the conversation can also set the
/// effort, or clear itself at the next user message.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Message {
    #[serde(rename = "role")]
    _role: IgnoredAny,
    content: Content,
    #[serde(default, rename = "output_config")]
    _output_config: Option<IgnoredAny>,
    #[serde(default, rename = "clear_at")]
    _clear_at: Option<IgnoredAny>,
}

impl Counted for Message {
    fn scan(&self) -> Scan {
        self.content.0
    }
}

/// Read the request fields of `body`, or `None` when it is no JSON object
/// with a model, a positive `max_tokens` and a list of messages, or when it
/// has a field that the reader does not name.
pub(super) fn read(body: &[u8]) -> Option<MessagesRequest> {
    serde_json::from_slice::<MessagesRequest>(body)
        .ok()
        .filter(|request| request.max_tokens > 0)
}

#[cfg(test)]
#[path = "../_tests_/request_body_tests.rs"]
mod tests;
