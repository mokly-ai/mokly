//! Attach described JavaScript definitions to the shared preparation pass.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Arc;

use mokly_model::canonical::compare_utf16;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::paths::is_repository_path;
use mokly_source_interface::tree::FileKind;

use crate::config::{relative, traversal};
use crate::config_types::ResolvedConfig;
use crate::diagnostic::{Code, Issue, invalid_source_path};
use crate::discovery::SourceKind;
use crate::error::Result;
use crate::identity;
use crate::input::ParsedEntry;
use crate::preparation::{Builder, PreparedCatalogue};
use crate::prepare_entry;
use crate::provided_entries;
use crate::storybook_links;
use crate::yaml::Document;
use crate::yaml_positions::Positions;

impl Builder {
    pub(crate) fn append_definitions(
        &self,
        prepared: &mut PreparedCatalogue,
        config: &ResolvedConfig,
        failed: &mut BTreeSet<String>,
        issues: &mut Vec<Issue>,
    ) -> Result<()> {
        let javascript: Vec<_> = prepared
            .inventory
            .files
            .iter()
            .filter(|file| {
                !file.excluded && matches!(file.kind, SourceKind::Module | SourceKind::Stories)
            })
            .cloned()
            .collect();
        if !javascript.is_empty() || config.modules.renderers.iter().any(Option::is_some) {
            let described = self.definitions.describe(config, &javascript)?;
            prepared.model.folders.extend(described.folders);
            prepared.javascript.generation = described.generation;
            prepared.javascript.bindings = described.bindings;
            prepared.warnings.extend(described.warnings);
            issues.extend(described.issues);
            let mut pending = Vec::new();
            for source in described.sources {
                if traversal(&source) || Path::new(&source).has_root() {
                    issues.push(Issue::new(
                        Code::ConfigInvalid,
                        MessageText::from(fixed!("invalid inventoried source ")).input(source),
                    ));
                    continue;
                }
                let source_path = config.repo_root.join(&source);
                match self.tree.project(&source_path) {
                    Ok(Some(node))
                        if node.kind == FileKind::File
                            && node.identity.starts_with(&config.repo_root) =>
                    {
                        prepared
                            .model
                            .sources
                            .extend([source, relative(&node.identity, &config.repo_root)]);
                    }
                    _ => issues.push(Issue::new(
                        Code::ConfigInvalid,
                        MessageText::from(fixed!("inventoried source "))
                            .input(source)
                            .fixed(fixed!(" must be a regular file inside repoRoot")),
                    )),
                }
            }
            let mut invalid_sources = Vec::new();
            for definition in described.entries {
                if !is_repository_path(&definition.source.path) {
                    invalid_sources.push(definition.source.path);
                    continue;
                }
                let Some(file) = javascript
                    .iter()
                    .find(|file| file.path == definition.exporting_file)
                else {
                    issues.push(Issue::new(
                        Code::InvalidMetadata,
                        fixed!("definition is not exported by a resolved entry module"),
                    ));
                    continue;
                };
                if !prepared.model.sources.contains(&definition.source.path) {
                    issues.push(Issue::new(
                        Code::InvalidMetadata,
                        fixed!("definition source is not inventoried"),
                    ));
                    continue;
                }
                let parsed = ParsedEntry {
                    issues: definition
                        .rendering
                        .issues
                        .iter()
                        .map(|diagnostic| {
                            let mut issue = diagnostic.issue.clone();
                            if let Some(slug) = &diagnostic.variant
                                && let Ok((path, _)) = identity::derive(
                                    &definition.input,
                                    file,
                                    &config.roots[file.root_index],
                                    &definition.source,
                                )
                            {
                                issue.entry_path = Some(format!("{path}/{slug}").into());
                            }
                            issue
                        })
                        .collect(),
                    input: definition.input,
                    document: Document {
                        value: serde_json::Value::Null,
                        positions: Positions::default(),
                    },
                    body: String::new(),
                    body_offset: 0,
                    text: String::new(),
                };
                match prepare_entry::prepare(
                    &parsed,
                    file,
                    &config.roots[file.root_index],
                    definition.kind,
                    definition.source.clone(),
                    &prepared.model.color_schemes,
                ) {
                    Ok(mut result) => {
                        for issue in &mut result.issues {
                            if let Some(location) = &mut issue.location {
                                if location.export.is_none() {
                                    location.export = definition.source.export.clone();
                                }
                            } else {
                                issue.location = Some(definition.source.clone());
                            }
                        }
                        if let Some(parent) = result.entries.first() {
                            pending
                                .push((parent.metadata.path.clone(), definition.rendering.clone()));
                        }
                        provided_entries::attach(
                            prepared,
                            &mut result.entries,
                            &definition.rendering,
                        );
                        storybook_links::attach(
                            &mut result.entries,
                            &definition.stories,
                            config.storybook_url(config.part_index_for_root(file.root_index)),
                        );
                        if let Some(validator) = result.validator {
                            let validator = Arc::new(validator);
                            for entry in &result.entries {
                                prepared
                                    .prop_validators
                                    .insert(entry.metadata.path.clone(), validator.clone());
                            }
                        }
                        if result.failed {
                            failed.extend(
                                result
                                    .entries
                                    .iter()
                                    .map(|entry| entry.metadata.path.clone()),
                            );
                        }
                        prepared.model.entries.extend(result.entries);
                        prepared.warnings.extend(result.warnings);
                        issues.extend(result.issues);
                    }
                    Err(issue) => issues.push(issue),
                }
            }
            invalid_sources.sort_by(|a, b| compare_utf16(a, b));
            invalid_sources.dedup();
            issues.extend(invalid_sources.iter().map(|path| invalid_source_path(path)));
            provided_entries::references(prepared, &pending, issues);
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/source_paths_tests.rs"]
mod source_paths_tests;
