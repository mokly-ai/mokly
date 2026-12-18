//! The `compiler` field: the authored compiler choice and the compiler of a side.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::config_types::ResolvedConfig;
use crate::config_validation::invalid;
use crate::error::Result;

/// The selected JavaScript compiler, by name or with its options.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(untagged)]
pub enum CompilerConfig {
    /// Select a compiler by name.
    Name(CompilerName),
    /// Select a compiler with its options.
    Options(CompilerOptions),
}

impl CompilerConfig {
    /// The compiler that this value selects.
    pub fn name(&self) -> CompilerName {
        match self {
            Self::Name(name) | Self::Options(CompilerOptions { name, .. }) => *name,
        }
    }
}

/// The compilers that a configuration can select.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum CompilerName {
    /// Mokly's own compiler, the esbuild path.
    Mokly,
    /// The Vite adapter.
    Vite,
}

/// The object form of the field: a compiler name and that compiler's options.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(deny_unknown_fields)]
#[ts(optional_fields)]
pub struct CompilerOptions {
    /// Compiler name.
    pub name: CompilerName,
    /// Configuration-relative path to the optional file of the Vite adapter.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<String>,
}

impl ResolvedConfig {
    /// The compiler of this side: the configured one, or Mokly's own compiler.
    pub fn compiler(&self) -> CompilerName {
        self.input
            .compiler
            .as_ref()
            .map_or(CompilerName::Mokly, CompilerConfig::name)
    }
}

/// Whether a value selects Mokly's own compiler, which has no options. Such a
/// value serializes as no field, so that it keeps the configuration key of a
/// configuration without the field.
pub(crate) fn selects_mokly(value: &Option<CompilerConfig>) -> bool {
    value
        .as_ref()
        .is_none_or(|compiler| compiler.name() == CompilerName::Mokly)
}

/// Check the options of the object form before the schema check, so that these
/// messages name the option instead of the whole field.
pub(crate) fn shape(value: &Value) -> Result<()> {
    let Some(object) = value.get("compiler").and_then(Value::as_object) else {
        return Ok(());
    };
    if let Some(field) = object
        .keys()
        .find(|field| !matches!(field.as_str(), "name" | "config"))
    {
        return Err(invalid(
            MessageText::from(fixed!("unknown configuration field: ")).input(field),
        ));
    }
    if object.get("name").and_then(Value::as_str) == Some("mokly") && object.contains_key("config")
    {
        return Err(invalid(fixed!(
            "compiler.config: the mokly compiler does not accept config"
        )));
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/config_compiler_tests.rs"]
mod config_compiler_tests;
