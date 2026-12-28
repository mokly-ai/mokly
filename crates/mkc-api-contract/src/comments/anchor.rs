//! Comment anchors and their publication-independent validation.

use mkc_domain::entry_path::EntryPath;
use mkc_mokly_contract::index_values::{ColorScheme, Viewport};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa::openapi::schema::{Array, ArrayBuilder, ObjectBuilder, Type};

use crate::error::{ApiError, Result};
use crate::input::{deserialize_present, full_commit_sha};

use super::input::MAX_JSON_INTEGER;

/// The original screen, view and part of a thread.
#[derive(Clone, Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Anchor {
    /// Full lowercase SHA of the commit where the thread started.
    #[schema(pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub commit: String,
    /// Entry path of the screen at that commit.
    pub screen_path: EntryPath,
    /// Zero-based index of the step. Omit for a screen outside a use case.
    #[serde(default, deserialize_with = "deserialize_present")]
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false, minimum = 0, maximum = 9007199254740991.0)]
    pub step_index: Option<i64>,
    #[expect(
        missing_docs,
        reason = "the inline viewport schema describes this field"
    )]
    #[schema(inline)]
    pub viewport: Viewport,
    #[expect(
        missing_docs,
        reason = "the inline color scheme schema describes this field"
    )]
    #[schema(inline)]
    pub color_scheme: ColorScheme,
    /// Screen, instance or element where the thread started.
    pub part: AnchorPart,
}

/// The part of the screen that the thread refers to.
#[derive(Clone, Debug, Deserialize, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub enum AnchorPart {
    /// The whole screen.
    Screen {},
    /// A component instance.
    Instance {
        /// Instance key.
        #[schema(pattern = "^[a-f0-9]{64}$")]
        key: String,
        /// Component title from the picked frame.
        #[schema(min_length = 1, max_length = 1024)]
        title: String,
        /// Instance ID from the picked frame.
        #[serde(rename = "instanceId")]
        #[schema(min_length = 1, max_length = 1024)]
        instance_id: String,
    },
    /// An element described relative to its owner.
    Element {
        /// The owner region, or null for an element outside every region.
        #[serde(deserialize_with = "Option::deserialize")]
        #[schema(required)]
        owner: Option<ElementOwner>,
        /// Child indexes from the owner region to the element.
        #[schema(schema_with = path_schema)]
        path: Vec<i64>,
        /// Element tag.
        #[schema(min_length = 1, max_length = 1024)]
        tag: String,
        /// Element ID, or null when absent.
        #[serde(deserialize_with = "Option::deserialize")]
        #[schema(required, max_length = 1024)]
        id: Option<String>,
        /// Element class name, or null when absent.
        #[serde(rename = "className", deserialize_with = "Option::deserialize")]
        #[schema(required, max_length = 1024)]
        class_name: Option<String>,
        /// Digest of the element's own text.
        #[schema(format = Int64, minimum = 0, maximum = 4294967295.0)]
        text: u32,
    },
}

/// The region that contains the anchored element.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub enum ElementOwner {
    /// The root region of the component's own page.
    Root {},
    /// A component instance region.
    Instance {
        /// Instance key.
        #[schema(pattern = "^[a-f0-9]{64}$")]
        key: String,
        /// Zero-based occurrence of this key and kind in the view.
        #[schema(minimum = 0, maximum = 9007199254740991.0)]
        copy: i64,
    },
    /// A slot region.
    Slot {
        /// Slot key.
        #[schema(pattern = "^[a-f0-9]{64}$")]
        key: String,
        /// Zero-based occurrence of this key and kind in the view.
        #[schema(minimum = 0, maximum = 9007199254740991.0)]
        copy: i64,
    },
}

impl Anchor {
    /// Check the anchor's form before checking it against a publication.
    pub fn validate(&self) -> Result<()> {
        if !full_commit_sha(&self.commit)
            || self.step_index.is_some_and(|index| !valid_index(index))
        {
            return Err(ApiError::ValidationFailed);
        }
        let valid = match &self.part {
            AnchorPart::Screen {} => true,
            AnchorPart::Instance {
                key,
                title,
                instance_id,
            } => valid_key(key) && valid_label(title) && valid_label(instance_id),
            AnchorPart::Element {
                owner,
                path,
                tag,
                id,
                class_name,
                ..
            } => {
                owner.as_ref().is_none_or(ElementOwner::valid)
                    && (1..=1024).contains(&path.len())
                    && path.iter().copied().all(valid_index)
                    && valid_label(tag)
                    && id.as_deref().is_none_or(valid_optional_label)
                    && class_name.as_deref().is_none_or(valid_optional_label)
            }
        };
        if !valid {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}

impl ElementOwner {
    /// Refuse a region whose key is no instance key or whose copy is out of range.
    pub(crate) fn valid(&self) -> bool {
        match self {
            Self::Root {} => true,
            Self::Instance { key, copy } | Self::Slot { key, copy } => {
                valid_key(key) && valid_index(*copy)
            }
        }
    }
}

fn valid_key(key: &str) -> bool {
    key.len() == 64
        && key
            .bytes()
            .all(|byte| byte.is_ascii_digit() || matches!(byte, b'a'..=b'f'))
}

fn valid_label(label: &str) -> bool {
    (1..=1024).contains(&label.chars().count())
}

fn valid_optional_label(label: &str) -> bool {
    label.chars().count() <= 1024
}

fn valid_index(index: i64) -> bool {
    (0..=MAX_JSON_INTEGER).contains(&index)
}

fn path_schema() -> Array {
    ArrayBuilder::new()
        .items(
            ObjectBuilder::new()
                .schema_type(Type::Integer)
                .minimum(Some(0.0))
                .maximum(Some(9007199254740991.0)),
        )
        .min_items(Some(1))
        .max_items(Some(1024))
        .build()
}

#[cfg(test)]
#[path = "_tests_/anchor_tests.rs"]
mod anchor_tests;
