//! The fields of a request body that can start paid work at the provider:
//! its tools, its MCP servers and its context management.

use serde::Deserialize;
use serde::de::{Deserializer, IgnoredAny};

use super::request_body_read::{AnyVisitor, Tag, tag};

/// The provider's tool types that the client runs, or whose input is in the
/// body. The provider adds a fixed prompt for each one.
const CLIENT_TOOL_TYPES: [&str; 5] = [
    "bash_",
    "text_editor_",
    "computer_",
    "memory_",
    "tool_search_tool_",
];

/// The context edits that only clear content. Each other edit, such as a
/// compaction, makes the provider run a pass of its own.
const CLEARING_EDITS: [&str; 2] = ["clear_tool_uses_20250919", "clear_thinking_20251015"];

/// Whether a request names a tool that the provider runs.
pub(super) struct Tools(pub(super) bool);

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
pub(super) struct Servers(pub(super) bool);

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

/// The context management of a request.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ContextManagement {
    #[serde(default)]
    edits: Option<Edits>,
}

impl ContextManagement {
    /// Whether an edit makes the provider run a pass of its own.
    pub(super) fn runs_a_pass(&self) -> bool {
        self.edits.as_ref().is_some_and(|edits| edits.0)
    }
}

/// Whether a list of context edits holds an edit that does more than clear.
struct Edits(bool);

impl<'de> Deserialize<'de> for Edits {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer
            .deserialize_seq(AnyVisitor::<Edit>::new("a list of context edits", |edit| {
                edit.kind == EditKind::Other
            }))
            .map(Self)
    }
}

#[derive(Deserialize)]
struct Edit {
    #[serde(rename = "type", deserialize_with = "tag")]
    kind: EditKind,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum EditKind {
    Clearing,
    Other,
}

impl Tag for EditKind {
    fn from_tag(tag: &str) -> Self {
        if CLEARING_EDITS.contains(&tag) {
            Self::Clearing
        } else {
            Self::Other
        }
    }
}
