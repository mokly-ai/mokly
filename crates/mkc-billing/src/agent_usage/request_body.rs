//! Read the price inputs of a Claude Messages request from its JSON body.
//!
//! The reader keeps no text of the body. It counts the images, the bytes of
//! their inline data, and each input that the body does not hold, such as a
//! PDF, a tool that the provider runs, an MCP server or a container.

use std::fmt;

use serde::Deserialize;
use serde::de::{Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};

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
    messages: Vec<Message>,
    #[serde(default)]
    tools: Option<Vec<Tool>>,
    #[serde(default)]
    mcp_servers: Option<Vec<IgnoredAny>>,
    #[serde(default)]
    container: Option<IgnoredAny>,
}

impl MessagesRequest {
    /// The content of the request, or the first input that the body does not
    /// hold.
    pub(super) fn scan(&self) -> Result<Scan, UnboundedRequest> {
        if self
            .mcp_servers
            .as_ref()
            .is_some_and(|servers| !servers.is_empty())
        {
            return Err(UnboundedRequest::McpServer);
        }
        if self.container.is_some() {
            return Err(UnboundedRequest::Container);
        }
        if self.tools.iter().flatten().any(Tool::runs_at_provider) {
            return Err(UnboundedRequest::ProviderTool);
        }
        let mut scan = self
            .system
            .as_ref()
            .map_or(Ok(Scan::default()), Content::scan)?;
        for message in &self.messages {
            scan.add(message.content.scan()?);
        }
        Ok(scan)
    }
}

/// The images of a request and the bytes of their inline data.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Scan {
    /// Image blocks, whatever their source.
    pub(super) images: u64,
    /// Bytes of the inline data of those images, in the body.
    pub(super) image_data_bytes: u64,
}

impl Scan {
    fn add(&mut self, other: Self) {
        self.images = self.images.saturating_add(other.images);
        self.image_data_bytes = self.image_data_bytes.saturating_add(other.image_data_bytes);
    }
}

#[derive(Deserialize)]
struct Message {
    content: Content,
}

#[derive(Deserialize)]
struct Tool {
    #[serde(default, rename = "type")]
    kind: Option<String>,
}

impl Tool {
    fn runs_at_provider(&self) -> bool {
        self.kind.as_deref().is_some_and(|kind| {
            kind != "custom"
                && !CLIENT_TOOL_TYPES
                    .iter()
                    .any(|prefix| kind.starts_with(prefix))
        })
    }
}

/// A content value: text, a list of blocks, or another value that holds no
/// block.
#[derive(Default)]
struct Content(Vec<Block>);

impl Content {
    fn scan(&self) -> Result<Scan, UnboundedRequest> {
        let mut scan = Scan::default();
        for block in &self.0 {
            scan.add(block.scan()?);
        }
        Ok(scan)
    }
}

#[derive(Deserialize)]
struct Block {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    source: Option<Source>,
    #[serde(default)]
    content: Option<Content>,
}

impl Block {
    fn scan(&self) -> Result<Scan, UnboundedRequest> {
        match (self.kind.as_str(), &self.source) {
            ("image", source) => Ok(Scan {
                images: 1,
                image_data_bytes: source
                    .as_ref()
                    .filter(|source| source.kind == "base64")
                    .and_then(|source| source.data)
                    .map_or(0, |data| data.0),
            }),
            ("container_upload", _) => Err(UnboundedRequest::Container),
            ("document", Some(source)) if source.kind == "base64" => {
                Err(UnboundedRequest::Document)
            }
            (_, Some(source)) => source.scan(),
            (_, None) => self
                .content
                .as_ref()
                .map_or(Ok(Scan::default()), Content::scan),
        }
    }
}

#[derive(Deserialize)]
struct Source {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    data: Option<TextLength>,
    #[serde(default)]
    content: Option<Content>,
}

impl Source {
    /// Text and inline data are in the body, nested blocks are scanned, and
    /// every other source, such as a URL or a file, is not in the body.
    fn scan(&self) -> Result<Scan, UnboundedRequest> {
        match self.kind.as_str() {
            "text" | "base64" => Ok(Scan::default()),
            "content" => self
                .content
                .as_ref()
                .map_or(Ok(Scan::default()), Content::scan),
            _ => Err(UnboundedRequest::Document),
        }
    }
}

/// The length in bytes of a JSON string, read with no copy when it has no
/// escapes.
#[derive(Clone, Copy)]
struct TextLength(u64);

impl<'de> Deserialize<'de> for TextLength {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_str(TextLengthVisitor)
    }
}

struct TextLengthVisitor;

impl Visitor<'_> for TextLengthVisitor {
    type Value = TextLength;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a string")
    }

    fn visit_str<E: serde::de::Error>(self, value: &str) -> Result<TextLength, E> {
        u64::try_from(value.len())
            .map(TextLength)
            .or(Err(E::custom("string too long")))
    }
}

impl<'de> Deserialize<'de> for Content {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(ContentVisitor)
    }
}

struct ContentVisitor;

impl<'de> Visitor<'de> for ContentVisitor {
    type Value = Content;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("text or a list of content blocks")
    }

    fn visit_str<E: serde::de::Error>(self, _: &str) -> Result<Content, E> {
        Ok(Content::default())
    }

    fn visit_unit<E: serde::de::Error>(self) -> Result<Content, E> {
        Ok(Content::default())
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut items: A) -> Result<Content, A::Error> {
        let mut blocks = Vec::new();
        while let Some(block) = items.next_element::<Block>()? {
            blocks.push(block);
        }
        Ok(Content(blocks))
    }

    fn visit_map<A: MapAccess<'de>>(self, mut entries: A) -> Result<Content, A::Error> {
        while entries.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
        Ok(Content::default())
    }
}

/// Read the request fields of `body`, or `None` when it is no JSON object
/// with a model, a positive `max_tokens` and a list of messages.
pub(super) fn read(body: &[u8]) -> Option<MessagesRequest> {
    serde_json::from_slice::<MessagesRequest>(body)
        .ok()
        .filter(|request| request.max_tokens > 0)
}
