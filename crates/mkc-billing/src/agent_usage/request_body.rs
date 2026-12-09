//! Read the price inputs of a Claude Messages request from its JSON body.
//!
//! The reader counts as it parses. It keeps no text of the body and no list
//! of its blocks, so its memory depends only on the nesting depth of the
//! body. It counts the images and the bytes of their inline data, and it
//! keeps the first input that the body does not hold, such as a PDF, a tool
//! that the provider runs, an MCP server or a container.

use serde::Deserialize;
use serde::de::{Deserializer, IgnoredAny};

use super::request_body_read::{
    AnyVisitor, ContentVisitor, Counted, SumVisitor, Tag, TextLength, tag,
};
use super::request_cost::UnboundedRequest;

/// The provider's tool types that the client runs. The provider adds a fixed
/// prompt for each one, and every other input of such a tool is in the body.
const CLIENT_TOOL_TYPES: [&str; 5] = [
    "bash_",
    "text_editor_",
    "computer_",
    "memory_",
    "tool_search_tool_",
];

/// The fields of a request that set its largest cost.
#[derive(Deserialize)]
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
}

impl MessagesRequest {
    /// The content of the request, or the first input that the body does not
    /// hold.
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
        let mut scan = self.system.map_or_else(Scan::default, |system| system.0);
        scan.add(self.messages.0);
        scan.unbounded.map_or(Ok(scan), Err)
    }
}

/// The images of a request, the bytes of their inline data, and the first
/// input that the body does not hold.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Scan {
    /// Image blocks, whatever their source.
    pub(super) images: u64,
    /// Bytes of the inline data of those images, in the body.
    pub(super) image_data_bytes: u64,
    /// The first input that the body does not hold.
    unbounded: Option<UnboundedRequest>,
}

impl Scan {
    /// Add `other` to this total. The first unbounded input stays.
    pub(super) fn add(&mut self, other: Self) {
        self.images = self.images.saturating_add(other.images);
        self.image_data_bytes = self.image_data_bytes.saturating_add(other.image_data_bytes);
        self.unbounded = self.unbounded.or(other.unbounded);
    }

    fn unbounded(cause: UnboundedRequest) -> Self {
        Self {
            unbounded: Some(cause),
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

#[derive(Deserialize)]
pub(super) struct Message {
    content: Content,
}

impl Counted for Message {
    fn scan(&self) -> Scan {
        self.content.0
    }
}

/// A content value, counted as it is read.
#[derive(Clone, Copy, Default)]
struct Content(Scan);

impl<'de> Deserialize<'de> for Content {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(ContentVisitor).map(Self)
    }
}

/// One content block. Its type and its source type are read with no copy.
#[derive(Deserialize)]
pub(super) struct Block {
    #[serde(rename = "type", deserialize_with = "tag")]
    kind: BlockKind,
    #[serde(default)]
    source: Option<Source>,
    #[serde(default)]
    content: Option<Content>,
}

impl Counted for Block {
    fn scan(&self) -> Scan {
        match (self.kind, &self.source) {
            (BlockKind::Image, source) => Scan {
                images: 1,
                image_data_bytes: source
                    .as_ref()
                    .filter(|source| source.kind == SourceKind::Base64)
                    .and_then(|source| source.data)
                    .map_or(0, |data| data.0),
                unbounded: None,
            },
            (BlockKind::ContainerUpload, _) => Scan::unbounded(UnboundedRequest::Container),
            (BlockKind::Document, Some(source)) if source.kind == SourceKind::Base64 => {
                Scan::unbounded(UnboundedRequest::Document)
            }
            (_, Some(source)) => source.scan(),
            (_, None) => self.content.map_or_else(Scan::default, |content| content.0),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum BlockKind {
    Image,
    Document,
    ContainerUpload,
    Other,
}

impl Tag for BlockKind {
    fn from_tag(tag: &str) -> Self {
        match tag {
            "image" => Self::Image,
            "document" => Self::Document,
            "container_upload" => Self::ContainerUpload,
            _ => Self::Other,
        }
    }
}

#[derive(Deserialize)]
struct Source {
    #[serde(rename = "type", deserialize_with = "tag")]
    kind: SourceKind,
    #[serde(default)]
    data: Option<TextLength>,
    #[serde(default)]
    content: Option<Content>,
}

impl Source {
    /// Text and inline data are in the body, nested blocks are counted, and
    /// every other source, such as a URL or a file, is not in the body.
    fn scan(&self) -> Scan {
        match self.kind {
            SourceKind::Text | SourceKind::Base64 => Scan::default(),
            SourceKind::Content => self.content.map_or_else(Scan::default, |content| content.0),
            SourceKind::Other => Scan::unbounded(UnboundedRequest::Document),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum SourceKind {
    Base64,
    Text,
    Content,
    Other,
}

impl Tag for SourceKind {
    fn from_tag(tag: &str) -> Self {
        match tag {
            "base64" => Self::Base64,
            "text" => Self::Text,
            "content" => Self::Content,
            _ => Self::Other,
        }
    }
}

/// Whether a request names a tool that the provider runs.
struct Tools(bool);

impl<'de> Deserialize<'de> for Tools {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer
            .deserialize_seq(AnyVisitor::<Tool>::new("a list of tools", |tool| {
                tool.kind == ToolKind::Provider
            }))
            .map(Self)
    }
}

#[derive(Deserialize)]
struct Tool {
    #[serde(default, rename = "type", deserialize_with = "tag")]
    kind: ToolKind,
}

#[derive(Clone, Copy, Default, PartialEq, Eq)]
enum ToolKind {
    #[default]
    Custom,
    Client,
    Provider,
}

impl Tag for ToolKind {
    fn from_tag(tag: &str) -> Self {
        if tag == "custom" {
            Self::Custom
        } else if CLIENT_TOOL_TYPES
            .iter()
            .any(|prefix| tag.starts_with(prefix))
        {
            Self::Client
        } else {
            Self::Provider
        }
    }
}

/// Whether a request names an MCP server.
struct Servers(bool);

impl<'de> Deserialize<'de> for Servers {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer
            .deserialize_seq(AnyVisitor::<IgnoredAny>::new(
                "a list of MCP servers",
                |_| true,
            ))
            .map(Self)
    }
}

/// Read the request fields of `body`, or `None` when it is no JSON object
/// with a model, a positive `max_tokens` and a list of messages.
pub(super) fn read(body: &[u8]) -> Option<MessagesRequest> {
    serde_json::from_slice::<MessagesRequest>(body)
        .ok()
        .filter(|request| request.max_tokens > 0)
}
