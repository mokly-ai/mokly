//! The content values and the content blocks of a request body.
//!
//! The reader names each block type that Claude Code sends, with the rule of
//! its tokens. A block type that it does not name, or a content object, is an
//! input whose tokens the body does not bound.

use std::fmt;

use serde::Deserialize;
use serde::de::value::MapAccessDeserializer;
use serde::de::{Deserializer, Error, MapAccess, Visitor};

use super::request_body::Scan;
use super::request_body_read::{ContentVisitor, Counted, Tag, TextLength, tag};
use super::request_cost::UnboundedRequest;

/// A content value, counted as it is read.
#[derive(Clone, Copy, Default)]
pub(super) struct Content(pub(super) Scan);

impl<'de> Deserialize<'de> for Content {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(ContentVisitor).map(Self)
    }
}

/// One content block. Its type is read as a kind, with no copy unless the
/// type has an escape.
#[derive(Deserialize)]
pub(super) struct Block {
    #[serde(rename = "type", deserialize_with = "tag")]
    kind: BlockKind,
    #[serde(default)]
    source: Option<SourceValue>,
    #[serde(default)]
    content: Option<Content>,
}

impl Counted for Block {
    fn scan(&self) -> Scan {
        let source = match &self.source {
            Some(SourceValue::Object(source)) => Some(source),
            Some(SourceValue::Name) | None => None,
        };
        match self.kind {
            BlockKind::Image => Scan::image(
                source
                    .filter(|source| source.kind == SourceKind::Base64)
                    .and_then(|source| source.data)
                    .map_or(0, |data| data.0),
            ),
            BlockKind::Document => source.map_or_else(Scan::unbounded_input, Source::scan),
            BlockKind::Nested => self.content.map_or_else(Scan::default, |content| content.0),
            BlockKind::Text => Scan::default(),
            BlockKind::ContainerUpload => Scan::refused(UnboundedRequest::Container),
            BlockKind::Other => Scan::unbounded_input(),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum BlockKind {
    Image,
    Document,
    /// A block whose content is a content value, such as a tool result.
    Nested,
    /// A block whose input is its own text, such as the input of a tool use
    /// or a reference to a tool of the request.
    Text,
    ContainerUpload,
    Other,
}

impl Tag for BlockKind {
    fn from_tag(tag: &str) -> Self {
        match tag {
            "image" => Self::Image,
            "document" => Self::Document,
            "tool_result" | "search_result" => Self::Nested,
            "text" | "tool_use" | "thinking" | "redacted_thinking" | "tool_reference"
            | "tool_addition" | "tool_removal" => Self::Text,
            "container_upload" => Self::ContainerUpload,
            _ => Self::Other,
        }
    }
}

/// The `source` of a block: a source object, or a name such as the URL of a
/// search result.
enum SourceValue {
    Name,
    Object(Source),
}

impl<'de> Deserialize<'de> for SourceValue {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(SourceVisitor)
    }
}

struct SourceVisitor;

impl<'de> Visitor<'de> for SourceVisitor {
    type Value = SourceValue;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a source object or a name")
    }

    fn visit_str<E: Error>(self, _: &str) -> Result<SourceValue, E> {
        Ok(SourceValue::Name)
    }

    fn visit_map<A: MapAccess<'de>>(self, entries: A) -> Result<SourceValue, A::Error> {
        Source::deserialize(MapAccessDeserializer::new(entries)).map(SourceValue::Object)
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
    /// The text of a document source and its nested blocks are in the body.
    /// The tokens of every other source, such as a PDF, a URL or a file, are
    /// not bounded by the body.
    fn scan(&self) -> Scan {
        match self.kind {
            SourceKind::Text => Scan::default(),
            SourceKind::Content => self.content.map_or_else(Scan::default, |content| content.0),
            SourceKind::Base64 | SourceKind::Other => Scan::unbounded_input(),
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
