//! Validate the PostCSS module of each part before a sidecar can start, and name the
//! module of each part and of the owner part of a linked file.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{FileKind, SourceTree};
use serde_json::Value;

use crate::config::invalid_path_text;
use crate::config_compiler::CompilerName;
use crate::config_inputs::ProjectedInput;
use crate::config_paths::confined_to_repository;
use crate::config_types::ResolvedConfig;
use crate::config_validation::{invalid, missing};
use crate::error::{CatalogueError, Result};

/// Check that each `postcss` value is a non-empty string before the schema
/// check, so that the path message of its setting wins over the schema's.
pub(crate) fn shape(value: &Value) -> Result<()> {
    let parts = value.get("parts").and_then(Value::as_array);
    let values = std::iter::once((MessageText::from(fixed!("postcss")), value.get("postcss")))
        .chain(
            parts
                .into_iter()
                .flatten()
                .enumerate()
                .map(|(index, part)| {
                    let setting = MessageText::from(fixed!("parts["))
                        .input(index)
                        .fixed(fixed!("].postcss"));
                    (setting, part.get("postcss"))
                }),
        );
    for (setting, value) in values {
        let Some(value) = value else {
            continue;
        };
        match value.as_str() {
            Some(path) if !path.is_empty() => {}
            Some(path) => return Err(path_error(&setting, path)),
            None => return Err(path_error(&setting, &value.to_string())),
        }
    }
    Ok(())
}

/// Check `value`, the `postcss` setting of part `part`. Under the Vite
/// adapter, only the text and lexical checks apply, because the setup
/// replaces the module.
pub(crate) fn validate_part(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
    part: usize,
    value: &str,
) -> Result<Option<ProjectedInput>> {
    let setting = config.part_setting(part, fixed!("postcss"));
    if value.is_empty()
        || invalid_path_text(value)
        || value.contains(':')
        || Path::new(value).has_root()
    {
        return Err(path_error(&setting, value));
    }
    let path = config.part_local_path(part, value);
    if !confined_to_repository(&config.repo_root, &[&path]) {
        return Err(path_error(&setting, value));
    }
    match config.compiler() {
        CompilerName::Mokly => {}
        CompilerName::Vite => return Ok(None),
    }
    if !matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("ts" | "mts" | "js" | "mjs" | "cjs")
    ) {
        return Err(file_error(&setting, value));
    }
    let node = match tree.project(&path) {
        Ok(Some(node)) => node,
        Ok(None) => return Err(missing(file_text(&setting, value), path)),
        Err(_) => return Err(file_error(&setting, value)),
    };
    if !confined_to_repository(&config.repo_root, &[&node.identity]) {
        return Err(path_error(&setting, value));
    }
    if node.kind != FileKind::File {
        return Err(file_error(&setting, value));
    }
    Ok(Some(ProjectedInput {
        path,
        identity: node.identity,
    }))
}

impl ResolvedConfig {
    /// The PostCSS module of the owner part of a file that the parts in `linking`
    /// link, when that part names one.
    pub fn owner_postcss(&self, path: &str, linking: &BTreeSet<usize>) -> Option<String> {
        self.part_postcss(self.owner_part(path, linking)?)
            .map(str::to_owned)
    }

    /// The name in messages of the `postcss` setting that names a resolved PostCSS
    /// module: the setting of the first part, in configuration order, with that
    /// module, such as `parts[1].postcss` in the parts shape. The words of the
    /// setting are fixed, and the part index is input.
    pub fn postcss_setting(&self, module: &str) -> MessageText {
        let part = (0..self.part_count())
            .find(|part| self.part_postcss(*part) == Some(module))
            .unwrap_or_default();
        self.part_setting(part, fixed!("postcss"))
    }
}

fn path_error(setting: &MessageText, value: &str) -> CatalogueError {
    invalid(
        setting
            .clone()
            .fixed(fixed!(
                " must name a base-folder-relative module inside repoRoot: "
            ))
            .input(value)
            .fixed(fixed!(
                "; choose an existing .ts, .mts, .js, .mjs or .cjs file"
            )),
    )
}

fn file_error(setting: &MessageText, value: &str) -> CatalogueError {
    invalid(file_text(setting, value))
}

fn file_text(setting: &MessageText, value: &str) -> MessageText {
    setting
        .clone()
        .fixed(fixed!(
            " module must be an existing regular .ts, .mts, .js, .mjs or .cjs file inside repoRoot: "
        ))
        .input(value)
}

#[cfg(test)]
#[path = "_tests_/config_postcss_tests.rs"]
mod config_postcss_tests;
