//! Request payloads of the render methods.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::bindings::{EntryBinding, SlotInput};
use crate::instance_edit::InstanceEdits;

/// Preview colour scheme.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ColorScheme {
    /// Light appearance.
    Light,
    /// Dark appearance.
    Dark,
}

/// Enclosing material-ignore scope at a component invocation.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum IgnoreScope {
    /// Ignore pairs inside this scope are active.
    Enabled,
    /// Ignore pairs inside this scope are suppressed.
    Disabled,
}

/// Render a screen by definition handle.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "RenderParams")]
pub struct Render {
    /// Loaded bundle generation.
    pub generation: String,
    /// Repository-relative module and export name.
    pub handle: String,
    /// Effective rendered parent or variant.
    pub entry: EntryBinding,
    /// Validated JSON data props.
    pub props: BTreeMap<String, Value>,
    /// Viewport identifier.
    pub viewport: String,
    /// Effective colour scheme.
    pub color_scheme: ColorScheme,
    /// Temporary prop edits by fragment-local instance key, absent for a saved view.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub instance_edits: Option<InstanceEdits>,
}

/// Render a registered component with core-owned slot placeholders.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "RenderComponentParams")]
pub struct RenderComponent {
    /// Shared render inputs.
    #[serde(flatten)]
    pub render: Render,
    /// Slot name to a placeholder or saved React value.
    pub slots: BTreeMap<String, SlotInput>,
    /// Enclosing ignore state.
    pub ignore_scope: IgnoreScope,
}

/// Render a composed Storybook story with exactly the requested data props.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "RenderStoryParams")]
pub struct RenderStory {
    /// Loaded bundle generation.
    pub generation: String,
    /// Repository-relative file and story export.
    pub story_id: String,
    /// Validated complete props of the story page.
    pub props: BTreeMap<String, Value>,
    /// Viewport identifier.
    pub viewport: String,
    /// Effective colour scheme.
    pub color_scheme: ColorScheme,
    /// Temporary prop edits by fragment-local instance key, absent for a saved view.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub instance_edits: Option<InstanceEdits>,
}

/// Render a synchronous complete page document.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[ts(rename = "RenderPageParams")]
pub struct RenderPage {
    /// Loaded bundle generation.
    pub generation: String,
    /// Repository-relative module and export name.
    pub handle: String,
}
