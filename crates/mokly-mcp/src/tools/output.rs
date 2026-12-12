//! The result of one tool call: its content and whether it is an error.

use serde::Serialize;

/// The MCP result of one tool call.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolOutput {
    /// The content, in order.
    pub content: Vec<Content>,
    /// Whether the call failed.
    pub is_error: bool,
}

/// One part of the content of a tool result.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Content {
    /// A text.
    Text {
        /// The text.
        text: String,
    },
    /// A picture.
    Image {
        /// The bytes in base64.
        data: String,
        /// The type of the bytes, such as `image/png`.
        #[serde(rename = "mimeType")]
        mime_type: String,
    },
}

impl ToolOutput {
    /// A successful result with one text.
    pub fn text(text: String) -> Self {
        Self {
            content: vec![Content::Text { text }],
            is_error: false,
        }
    }

    /// A tool error with its text.
    pub fn error(text: String) -> Self {
        Self {
            content: vec![Content::Text { text }],
            is_error: true,
        }
    }

    /// A PNG picture and the line that describes it.
    pub fn picture(png: String, text: String) -> Self {
        Self {
            content: vec![
                Content::Image {
                    data: png,
                    mime_type: "image/png".into(),
                },
                Content::Text { text },
            ],
            is_error: false,
        }
    }
}
