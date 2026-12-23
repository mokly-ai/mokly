//! The context of an agent message: the branch, the frame and the selection that the stage
//! showed at the send.

use std::result;

use mkc_domain::validation;
use mkc_mokly_contract::index_values::{ColorScheme, Viewport};
use serde::{Deserialize, Deserializer, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, Result};

/// The largest step index, path index and region copy of a context.
const MAX_INDEX: u32 = 1_000_000;
/// The largest number of indexes in the path of an element.
const MAX_PATH: usize = 1_000;
/// The largest number of UTF-8 bytes in a text of a context.
const MAX_TEXT: usize = 1_024;

/// What the stage showed when the starter sent the message.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentMessageContext {
    /// The branch that the stage showed: a valid Git branch name of at most 255 UTF-8 bytes.
    #[schema(min_length = 1, max_length = 255)]
    pub branch: String,
    pub frame: ContextFrame,
    /// The title of the frame's entry: 1 to 1,024 UTF-8 bytes with no control characters.
    #[schema(min_length = 1, max_length = 1024)]
    pub screen_title: String,
    /// The starter's selection in the frame, or null for a selected frame alone or no selection.
    #[serde(deserialize_with = "nullable")]
    #[schema(required)]
    pub selection: Option<ContextSelection>,
}

/// The frame of a context, as the viewer's `FrameRef` names it.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ContextFrame {
    /// The entry path: 1 to 1,024 UTF-8 bytes with no control characters.
    #[schema(min_length = 1, max_length = 1024)]
    pub screen_path: String,
    /// The step of a use case.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schema(required = false, nullable = false, minimum = 0, maximum = 1_000_000)]
    pub step_index: Option<u32>,
    /// The viewport of a screen. A page or a document has none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schema(required = false, nullable = false)]
    pub viewport: Option<Viewport>,
    pub color_scheme: ColorScheme,
}

/// A selected instance, or a selected element with the component that holds it.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
pub enum ContextSelection {
    Instance {
        /// The instance key: 64 lowercase hexadecimal characters.
        #[schema(pattern = "^[0-9a-f]{64}$")]
        key: String,
        component: ContextComponent,
    },
    Element {
        element: ContextElement,
        /// The component of the instance region that holds the element, or null.
        #[serde(deserialize_with = "nullable")]
        #[schema(required)]
        component: Option<ContextComponent>,
    },
}

/// A registered component, by its entry path and its title.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct ContextComponent {
    /// 1 to 1,024 UTF-8 bytes with no control characters.
    #[schema(min_length = 1, max_length = 1024)]
    pub path: String,
    /// 1 to 1,024 UTF-8 bytes with no control characters.
    #[schema(min_length = 1, max_length = 1024)]
    pub title: String,
}

/// The viewer's `ElementRef` of the selected element.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ContextElement {
    /// Equal to the `screenPath` of the frame.
    #[schema(min_length = 1, max_length = 1024)]
    pub screen_path: String,
    /// Equal to the `stepIndex` of the frame.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schema(required = false, nullable = false, minimum = 0, maximum = 1_000_000)]
    pub step_index: Option<u32>,
    /// Equal to the `viewport` of the frame.
    pub viewport: Viewport,
    /// Equal to the `colorScheme` of the frame.
    pub color_scheme: ColorScheme,
    /// The owner region, or null for an element outside every region.
    #[serde(deserialize_with = "nullable")]
    #[schema(required)]
    pub owner: Option<ElementOwner>,
    /// The child indexes from the owner region down to the element: 1 to 1,000 indexes, each
    /// from 0 to 1,000,000.
    #[schema(min_items = 1, max_items = 1000)]
    pub path: Vec<u32>,
    /// 1 to 1,024 UTF-8 bytes with no control characters.
    #[schema(min_length = 1, max_length = 1024)]
    pub tag: String,
    /// 1 to 1,024 UTF-8 bytes with no control characters, or null.
    #[serde(deserialize_with = "nullable")]
    #[schema(required, min_length = 1, max_length = 1024)]
    pub id: Option<String>,
    /// 1 to 1,024 UTF-8 bytes with no control characters, or null.
    #[serde(deserialize_with = "nullable")]
    #[schema(required, min_length = 1, max_length = 1024)]
    pub class_name: Option<String>,
    /// The own-text digest: an integer from 0 to 4,294,967,295.
    #[schema(value_type = u64, minimum = 0, maximum = 4_294_967_295.0)]
    pub text: u32,
}

/// The owner region of an element.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
pub enum ElementOwner {
    /// The root region of a component's own page.
    Root,
    Instance {
        /// 64 lowercase hexadecimal characters.
        #[schema(pattern = "^[0-9a-f]{64}$")]
        key: String,
        /// The place of the region among the regions of its kind and key, from 0 to 1,000,000.
        #[schema(minimum = 0, maximum = 1_000_000)]
        copy: u32,
    },
    Slot {
        /// 64 lowercase hexadecimal characters.
        #[schema(pattern = "^[0-9a-f]{64}$")]
        key: String,
        /// The place of the region among the regions of its kind and key, from 0 to 1,000,000.
        #[schema(minimum = 0, maximum = 1_000_000)]
        copy: u32,
    },
}

impl AgentMessageContext {
    /// Refuse a context that breaks a rule of its fields, or whose element has another scope
    /// than its frame.
    pub fn validate(&self) -> Result<()> {
        let frame = &self.frame;
        let valid = validation::branch(&self.branch)
            && text(&self.screen_title)
            && text(&frame.screen_path)
            && frame.step_index.is_none_or(index)
            && match &self.selection {
                None => true,
                Some(ContextSelection::Instance {
                    key: name,
                    component,
                }) => key(name) && component.valid(),
                Some(ContextSelection::Element { element, component }) => {
                    element.valid(frame) && component.as_ref().is_none_or(ContextComponent::valid)
                }
            };
        if !valid {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}

impl ContextComponent {
    fn valid(&self) -> bool {
        text(&self.path) && text(&self.title)
    }
}

impl ContextElement {
    fn valid(&self, frame: &ContextFrame) -> bool {
        let owner = match &self.owner {
            None | Some(ElementOwner::Root) => true,
            Some(ElementOwner::Instance { key: name, copy })
            | Some(ElementOwner::Slot { key: name, copy }) => key(name) && index(*copy),
        };
        self.screen_path == frame.screen_path
            && self.step_index == frame.step_index
            && Some(self.viewport) == frame.viewport
            && self.color_scheme == frame.color_scheme
            && owner
            && (1..=MAX_PATH).contains(&self.path.len())
            && self.path.iter().copied().all(index)
            && text(&self.tag)
            && self.id.as_deref().is_none_or(text)
            && self.class_name.as_deref().is_none_or(text)
    }
}

/// A field that must be present and can be null, rather than a missing field read as null.
fn nullable<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    deserializer: D,
) -> result::Result<Option<T>, D::Error> {
    Option::deserialize(deserializer)
}

/// A text of 1 to 1,024 UTF-8 bytes with no control characters.
fn text(value: &str) -> bool {
    !value.is_empty() && value.len() <= MAX_TEXT && !value.chars().any(char::is_control)
}

/// An index from 0 to 1,000,000.
fn index(value: u32) -> bool {
    value <= MAX_INDEX
}

/// An instance key: 64 lowercase hexadecimal characters.
fn key(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

#[cfg(test)]
#[path = "_tests_/context_tests.rs"]
mod context_tests;
