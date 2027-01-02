//! Definition inventories returned by describe; catalogue projection is separate.

use std::collections::BTreeMap;

use mokly_model::removed_field::RemovedField;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::controls::{Control, StoryHints};
use crate::definition_metadata::{EntryMetadata, EntryReference, UseCaseStep};
use crate::diagnostics::DefinitionDiagnostic;
use crate::methods::ColorScheme;

/// One malformed value of a story's composed `mokly` parameter.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct IgnoredParameter {
    /// Dotted parameter path.
    pub path: String,
    /// Reason the value does not apply.
    pub reason: IgnoredParameterReason,
}

/// Validation outcome for a malformed Storybook mapping.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum IgnoredParameterReason {
    /// Expected a plain object.
    NotAnObject,
    /// Expected a boolean.
    NotABoolean,
    /// Unknown field of `mokly`.
    UnknownField,
    /// Unknown key in `colorSchemes`.
    UnknownColorScheme,
    /// Unknown key in `viewports`.
    UnknownViewport,
}

/// A saved props set with typed metadata overrides.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Variant {
    /// Non-data inference exclusions, before catalogue path derivation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub excluded_props: Option<Vec<String>>,
    /// Invalid Storybook parameter values, before catalogue path derivation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ignored_parameters: Option<Vec<IgnoredParameter>>,
    /// Authored final path segment.
    pub slug: String,
    /// Display title.
    pub title: String,
    /// Data prop replacements, or the story variant's complete data args.
    pub props: BTreeMap<String, Value>,
    /// Description override.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub description: Option<String>,
    /// Ordered tag override.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub tags: Option<Vec<String>>,
    /// Previous path override.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub moved_from: Option<String>,
    /// Effective colour scheme override.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub color_schemes: Option<Vec<ColorScheme>>,
    /// Address-bar label override.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub address: Option<String>,
    /// Removed fields that the screen variant declares.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<RemovedField>>")]
    pub removed_fields: Vec<RemovedField>,
    /// Flow membership override.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub use_case_paths: Option<Vec<EntryReference>>,
    /// Saved React slot handles retained in the Node generation.
    #[serde(default)]
    pub slots: BTreeMap<String, String>,
}

/// An exported definition with all declarative fields represented explicitly.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Definition {
    /// Non-data inference exclusions, before catalogue path derivation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub excluded_props: Option<Vec<String>>,
    /// Invalid Storybook parameter values, before catalogue path derivation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ignored_parameters: Option<Vec<IgnoredParameter>>,
    /// Repository-relative module and export name.
    pub handle: String,
    /// Module that created the definition; it can differ from the exporting module.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source_path: Option<String>,
    /// Shared entry metadata.
    #[serde(flatten)]
    pub metadata: EntryMetadata,
    /// Removed fields that the entry declares.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<RemovedField>>")]
    pub removed_fields: Vec<RemovedField>,
    /// Authored schema JSON; only the core's PropValidator interprets it.
    #[serde(
        default,
        deserialize_with = "schema_value",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub prop_schema: Option<Value>,
    /// Entry's own data props.
    #[serde(default)]
    pub props: BTreeMap<String, Value>,
    /// Saved variants in authored order.
    #[serde(default)]
    pub variants: Vec<Variant>,
    /// Declared optional React slot names.
    #[serde(default)]
    pub slots: Vec<String>,
    /// Custom element name for HTML invocations.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub element: Option<String>,
    /// Explicit control overrides.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub controls: Option<BTreeMap<String, Control>>,
    /// Candidate control keys in authored order, before the core omits uneditable props.
    #[serde(default)]
    pub control_order: Vec<String>,
    /// The first included story's hints for the component parent's controls.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub arg_types: Option<BTreeMap<String, StoryHints>>,
    /// Effective colour schemes.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub color_schemes: Option<Vec<ColorScheme>>,
    /// Address-bar label.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub address: Option<String>,
    /// Authored flow memberships.
    #[serde(default)]
    pub use_case_paths: Vec<EntryReference>,
    /// Public component stylesheet paths.
    #[serde(default)]
    pub stylesheets: Vec<String>,
    /// Ordered use-case steps.
    #[serde(default)]
    pub steps: Vec<UseCaseStep>,
    /// Ordered folder child slugs.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub order: Option<Vec<String>>,
    /// Folder visibility.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub hidden: Option<bool>,
}

/// Story inventory after non-data args have been excluded.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Story {
    /// File and export name.
    pub id: String,
    /// Published Storybook ID, when it can be derived.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub storybook_id: Option<String>,
    /// Display title.
    pub title: String,
    /// Data args of this composed story.
    pub props: BTreeMap<String, Value>,
    /// Schema-independent control hints by arg name.
    #[serde(default)]
    pub arg_types: BTreeMap<String, StoryHints>,
}

/// The lookup inputs for a stories entry, before its catalogue path resolves.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct StoryRegistration {
    /// The stories entry whose binding supplies the resolved path.
    pub handle: String,
    /// The portable component digest, or `opaque` when the core uses the stories closure.
    pub identity: String,
    /// Whether the registered component receives implicit content slots.
    pub content_slots: bool,
    /// Related declaring modules by graph. An empty map requires a shared key input.
    pub modules: BTreeMap<String, Vec<String>>,
}

/// Every definition and every source diagnostic of a bundle generation.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Definitions {
    /// React screens.
    pub screens: Vec<Definition>,
    /// Synchronous pages.
    pub pages: Vec<Definition>,
    /// Use-case records.
    pub use_cases: Vec<Definition>,
    /// Folder records.
    pub folders: Vec<Definition>,
    /// Registered components.
    pub components: Vec<Definition>,
    /// All included stories, including each component parent's story.
    pub stories: Vec<Story>,
    /// Story component registrations available to this generation's renderers.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub story_registrations: Option<Vec<StoryRegistration>>,
    /// For each installed module of a base, the repository files that Node loaded behind it
    /// during evaluation, with their digests. A file of the working tree that the base loads has
    /// its private name, with the files that decided this load. Absent when Node loaded none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub repository_loads: Option<BTreeMap<String, BTreeMap<String, String>>>,
    /// Source-attributed authoring diagnostics; these do not invalidate framing.
    #[serde(default)]
    pub diagnostics: Vec<DefinitionDiagnostic>,
}

fn schema_value<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<Value>, D::Error> {
    Ok(Some(Value::deserialize(deserializer)?))
}
