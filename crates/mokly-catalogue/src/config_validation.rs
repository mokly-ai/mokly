//! Configuration schema and semantic validation shared with the editor schema.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use jsonschema::error::ValidationErrorKind;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::SourceLocation;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use serde_json::Value;

use crate::config_parts::part_setting;
use crate::config_types::{Config, SourcePackage, SourcePackages};
use crate::diagnostic::{Code, Issue};
use crate::error::{CatalogueError, Result};
use crate::globs::{self, GlobSyntax};
use crate::locations::{at, json_positions};
use crate::{config_compiler, config_parts, config_postcss, storybook_links};

/// Exact schema shipped by the public package; no schema is fetched at runtime.
pub const CONFIG_SCHEMA: &str = include_str!("../../../packages/mokly/config.schema.json");

/// Parse a data-only config, reject unknown fields, and normalize ordered sets.
pub fn parse(text: &str, path: &str) -> Result<Config> {
    let value: Value = match serde_json::from_str(text) {
        Ok(value) => value,
        Err(error) => {
            let message = MessageText::from(fixed!("invalid JSON: ")).input(&error);
            return Err(json_error(path, &error, message));
        }
    };
    config_parts::shape(&value)?;
    config_compiler::shape(&value)?;
    config_postcss::shape(&value)?;
    let schema: Value = serde_json::from_str(CONFIG_SCHEMA)
        .expect("the embedded configuration schema is valid JSON");
    let validator = jsonschema::draft202012::options()
        .build(&schema)
        .expect("the embedded configuration schema is valid JSON Schema");
    if let Err(error) = validator.validate(&value) {
        let pointer = error.instance_path().as_str();
        let positions = json_positions(text);
        let (field, message) = match error.kind() {
            ValidationErrorKind::AdditionalProperties { unexpected } => {
                let name = unexpected.first().cloned().unwrap_or_default();
                (
                    format!("{pointer}/{name}"),
                    MessageText::from(fixed!("unknown configuration field: ")).input(name),
                )
            }
            ValidationErrorKind::FalseSchema if pointer.ends_with("/files") => (
                pointer.into(),
                setting(pointer).fixed(fixed!(" requires dir")),
            ),
            _ => (
                pointer.into(),
                setting(pointer).fixed(fixed!(": ")).input(&error),
            ),
        };
        return Err(CatalogueError::Config(
            Issue::new(Code::ConfigInvalid, message).at(at(
                path,
                text,
                positions.get(&field).copied().unwrap_or(0),
            )),
        ));
    }
    let mut config: Config = match serde_json::from_value(value) {
        Ok(config) => config,
        Err(error) => {
            return Err(invalid(
                MessageText::new()
                    .input(path)
                    .fixed(fixed!(": "))
                    .input(error),
            ));
        }
    };
    let named = config.parts.is_some();
    let parts = config.effective_parts();
    for (part, value) in parts.iter().enumerate() {
        storybook_links::validate(
            value.storybook.as_ref(),
            &part_setting(named, part, fixed!("storybook")),
        )?;
        let mut directories = BTreeSet::new();
        for (index, root) in value.roots.iter().flatten().enumerate() {
            let setting = part_setting(
                named,
                part,
                MessageText::from(fixed!("roots["))
                    .input(index)
                    .fixed(fixed!("]")),
            );
            if !root.dir.is_empty() && !directories.insert(&root.dir) {
                return Err(invalid(
                    setting
                        .fixed(fixed!(".dir: duplicate directory "))
                        .input(&root.dir),
                ));
            }
            if let Some(files) = &root.files
                && let Err(reason) = globs::compile(files, GlobSyntax::Posix)
            {
                return Err(invalid(
                    setting.fixed(fixed!(".files: ")).append(reason.text()),
                ));
            }
        }
        let mut matches = BTreeSet::new();
        for (index, rule) in value.stylesheets.iter().flatten().enumerate() {
            if !matches.insert(&rule.r#match) {
                let field = MessageText::from(fixed!("stylesheets["))
                    .input(index)
                    .fixed(fixed!("].match"));
                return Err(invalid(
                    part_setting(named, part, field)
                        .fixed(fixed!(": duplicate match "))
                        .input(&rule.r#match),
                ));
            }
        }
    }
    let mut watch_paths = BTreeSet::new();
    for rule in config
        .watch
        .iter()
        .flat_map(|watch| watch.rules.iter().flatten())
    {
        if let Err(reason) = globs::compile(&rule.paths, GlobSyntax::Posix) {
            return Err(invalid(
                MessageText::from(fixed!("watch.rules.paths: ")).append(reason.text()),
            ));
        }
        for path in &rule.paths {
            if !watch_paths.insert(path) {
                return Err(invalid(
                    MessageText::from(fixed!("watch.rules.paths: duplicate watch path "))
                        .input(path),
                ));
            }
        }
    }
    let schemes = config
        .color_schemes
        .get_or_insert_with(|| vec![ColorScheme::Light]);
    schemes.sort();
    if let Some(module) = &mut config.module_resolution {
        if let Some(packages) = &mut module.source_packages {
            normalize_source_packages(packages, path, text)?;
        }
        for values in [
            &mut module.conditions,
            &mut module.main_fields,
            &mut module.resolve_extensions,
        ]
        .into_iter()
        .flatten()
        {
            let mut seen = BTreeSet::new();
            values.retain(|value| seen.insert(value.clone()));
        }
    }
    Ok(config)
}

fn normalize_source_packages(packages: &mut SourcePackages, path: &str, text: &str) -> Result<()> {
    for (package, entry) in packages {
        let SourcePackage::Folders(folders) = entry else {
            continue;
        };
        let mut normalized = BTreeMap::new();
        for (build, source) in &*folders {
            let directory = source_folder(build);
            if let Some((previous, _)) = normalized.insert(directory.clone(), (build, source)) {
                let package_key = package.replace('~', "~0").replace('/', "~1");
                let folder_key = build.replace('~', "~0").replace('/', "~1");
                let pointer =
                    format!("/moduleResolution/sourcePackages/{package_key}/{folder_key}");
                let position = json_positions(text).get(&pointer).copied().unwrap_or(0);
                let message = MessageText::from(fixed!("moduleResolution.sourcePackages[\""))
                    .escaped_input(package, Escape::Debug)
                    .fixed(fixed!("\"]: duplicate build folder \""))
                    .escaped_input(&directory, Escape::Debug)
                    .fixed(fixed!("\" from \""))
                    .escaped_input(previous, Escape::Debug)
                    .fixed(fixed!("\" and \""))
                    .escaped_input(build, Escape::Debug)
                    .fixed(fixed!("\""));
                return Err(CatalogueError::Config(
                    Issue::new(Code::ConfigInvalid, message).at(at(path, text, position)),
                ));
            }
        }
        *folders = normalized
            .into_iter()
            .map(|(build, (_, source))| (build, source_folder(source)))
            .collect();
    }
    Ok(())
}

fn source_folder(path: &str) -> String {
    let path = path
        .split('/')
        .filter(|part| !matches!(*part, "" | "."))
        .collect::<Vec<_>>()
        .join("/");
    if path.is_empty() { ".".into() } else { path }
}

fn json_error(path: &str, error: &serde_json::Error, message: MessageText) -> CatalogueError {
    CatalogueError::Config(Issue::new(Code::ConfigInvalid, message).at(SourceLocation {
        path: path.into(),
        line: error.line(),
        column: error.column(),
        export: None,
    }))
}

/// A configuration error of one issue without a source coordinate: fixed
/// words, such as `fixed!("…")`, or a [`MessageText`] of fixed words and input
/// values.
pub(crate) fn invalid(message: impl Into<MessageText>) -> CatalogueError {
    CatalogueError::Config(Issue::new(Code::ConfigInvalid, message))
}

/// A configuration error of a setting that names `path`, which does not exist.
pub(crate) fn missing(message: impl Into<MessageText>, path: PathBuf) -> CatalogueError {
    CatalogueError::Config(Issue::new(Code::ConfigInvalid, message).missing(path))
}

/// The setting at a JSON pointer of the configuration, such as `roots[0].dir`,
/// as input, because the configuration names its keys. The empty pointer is
/// Mokly's word `configuration`.
fn setting(pointer: &str) -> MessageText {
    let mut text = String::new();
    for part in pointer.trim_start_matches('/').split('/') {
        if part.bytes().all(|c| c.is_ascii_digit()) && !part.is_empty() {
            text.push_str(&format!("[{part}]"));
        } else {
            if !text.is_empty() {
                text.push('.');
            }
            text.push_str(part);
        }
    }
    if text.is_empty() {
        MessageText::from(fixed!("configuration"))
    } else {
        MessageText::new().input(text)
    }
}

#[cfg(test)]
#[path = "_tests_/config_tests.rs"]
mod config_tests;

#[cfg(test)]
#[path = "_tests_/config_alias_tests.rs"]
mod config_alias_tests;

#[cfg(test)]
#[path = "_tests_/config_storybook_url_tests.rs"]
mod config_storybook_url_tests;
