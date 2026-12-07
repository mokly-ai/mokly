//! Validate the configured PostCSS module before a sidecar can start.

use std::path::Path;

use mokly_source_interface::tree::{FileKind, SourceTree};
use serde_json::Value;

use crate::config::invalid_path_text;
use crate::config_inputs::ProjectedInput;
use crate::config_paths::confined_to_repository;
use crate::config_types::ResolvedConfig;
use crate::config_validation::invalid;
use crate::error::{CatalogueError, Result};

pub(crate) fn shape(value: &Value) -> Result<()> {
    if value.get("parts").is_some() {
        for field in ["roots", "renderer", "postcss", "stylesheets", "storybook"] {
            if value.get(field).is_some() {
                return Err(invalid(format!(
                    "{field}: a configuration with parts sets this field in a part, not at the top level"
                )));
            }
        }
    }
    if let Some(compiler) = value.get("compiler")
        && let Some(object) = compiler.as_object()
        && let Some(field) = object
            .keys()
            .find(|field| !matches!(field.as_str(), "name" | "config"))
    {
        return Err(invalid(format!("unknown configuration field: {field}")));
    }
    if let Some(compiler) = value.get("compiler")
        && compiler.get("name").and_then(Value::as_str) == Some("mokly")
        && compiler.get("config").is_some()
    {
        return Err(invalid(
            "compiler.config: the mokly compiler does not accept config",
        ));
    }
    if let Some(value) = value.get("postcss") {
        match value.as_str() {
            Some(path) if !path.is_empty() => {}
            Some(path) => return Err(path_error("postcss", path)),
            None => return Err(path_error("postcss", &value.to_string())),
        }
    }
    Ok(())
}

pub(crate) fn validate(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
) -> Result<Option<ProjectedInput>> {
    let mut first = None;
    for (part_index, part) in config.parts().into_iter().enumerate() {
        if let Some(input) = validate_part_value(tree, config, part_index, part.postcss.as_deref())?
        {
            first.get_or_insert(input);
        }
    }
    Ok(first)
}

pub(crate) fn validate_part(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
    part_index: usize,
) -> Result<Option<ProjectedInput>> {
    let part = config.parts().into_iter().nth(part_index);
    validate_part_value(
        tree,
        config,
        part_index,
        part.and_then(|part| part.postcss).as_deref(),
    )
}

fn validate_part_value(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
    part_index: usize,
    value: Option<&str>,
) -> Result<Option<ProjectedInput>> {
    let Some(value) = value else {
        return Ok(None);
    };
    let setting = if config.input.parts.is_some() {
        format!("parts[{part_index}].postcss")
    } else {
        "postcss".into()
    };
    if value.is_empty()
        || invalid_path_text(value)
        || value.contains(':')
        || Path::new(value).has_root()
    {
        return Err(path_error(&setting, value));
    }
    let path = config.part_local_path(part_index, value);
    if !confined_to_repository(&config.repo_root, &[&path]) {
        return Err(path_error(&setting, value));
    }
    if config.is_vite() {
        return Ok(None);
    }
    if !matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("ts" | "mts" | "js" | "mjs" | "cjs")
    ) {
        return Err(file_error(&setting, value));
    }
    let node = match tree.project(&path) {
        Ok(Some(node)) => node,
        _ => return Err(file_error(&setting, value)),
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

fn path_error(setting: &str, value: &str) -> CatalogueError {
    invalid(format!(
        "{setting} must name a base-folder-relative module inside repoRoot: {value}; choose an existing .ts, .mts, .js, .mjs or .cjs file"
    ))
}

fn file_error(setting: &str, value: &str) -> CatalogueError {
    invalid(format!(
        "{setting} module must be an existing regular .ts, .mts, .js, .mjs or .cjs file inside repoRoot: {value}"
    ))
}

#[cfg(test)]
#[path = "_tests_/config_postcss_tests.rs"]
mod config_postcss_tests;
