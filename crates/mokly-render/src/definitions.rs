//! Describe feeds every exported definition into the catalogue's one validator.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::definition_provider::{Definitions, ProvidedStory};
use mokly_catalogue::discovery::{SourceFile, SourceKind};
use mokly_catalogue::render_sources::{DefinitionIssue, ResolvedDefinition, StoryRegistration};
use mokly_model::axes::EntryKind;
use mokly_model::catalogue::FolderRecord;
use mokly_source_interface::tree::FileKind;

use crate::error::Result;
use crate::runtime::Runtime;
use crate::{bundle_repairs, definition_handle, definition_input, diagnostics};

pub(crate) fn describe(
    runtime: &Runtime,
    config: &ResolvedConfig,
    files: &[SourceFile],
) -> Result<Definitions> {
    if files.is_empty() && config.modules.renderers.iter().all(Option::is_none) {
        return Ok(Definitions::default());
    }
    let (mut generation, described) = bundle_repairs::describe(runtime, config, files)?;
    generation.unattributed = unattributed(&described, files);
    let mut registrations: Vec<_> = described
        .story_registrations
        .unwrap_or_default()
        .into_iter()
        .map(|record| StoryRegistration {
            handle: record.handle,
            identity: record.identity,
            content_slots: record.content_slots,
            modules: record.modules,
        })
        .collect();
    registrations.sort_by(|left, right| left.handle.cmp(&right.handle));
    generation.story_registrations = registrations.into();
    // A generated file that the tree of this side lacks cannot become public.
    let plugin_sources = generation.plugin_sources.iter().filter(|path| {
        matches!(
            runtime.tree.project(&config.repo_root.join(path)),
            Ok(Some(node)) if node.kind == FileKind::File
                && node.identity.starts_with(&config.repo_root)
        )
    });
    let mut result = Definitions {
        sources: generation
            .modules
            .keys()
            .chain(plugin_sources)
            .filter(|path| !path.split('/').any(|part| part == "node_modules"))
            .cloned()
            .collect(),
        generation: Some(generation),
        ..Default::default()
    };
    let mut diagnostics = described.diagnostics;
    let mut stories_by_file = BTreeMap::<_, Vec<_>>::new();
    for story in &described.stories {
        let (file, export) = definition_handle::split(&story.id);
        stories_by_file
            .entry(file)
            .or_default()
            .push((export, story));
    }
    if let Some(warning) = runtime.base_warning() {
        result.warnings.push(warning);
    }
    for (kind, definitions) in [
        (EntryKind::Screen, described.screens),
        (EntryKind::Component, described.components),
        (EntryKind::Page, described.pages),
        (EntryKind::UseCase, described.use_cases),
    ] {
        for definition in definitions {
            let story = story(files, &definition.handle);
            let mut entry = definition_input::entry(&definition, kind, story);
            let (owned, remaining): (Vec<_>, Vec<_>) =
                diagnostics.into_iter().partition(|diagnostic| {
                    diagnostic.module == entry.exporting_file
                        && diagnostic.export_name == entry.source.export
                });
            diagnostics = remaining;
            entry.rendering.issues = owned
                .iter()
                .map(|diagnostic| DefinitionIssue {
                    variant: diagnostic.variant_slug.clone(),
                    issue: diagnostics::issue(diagnostic),
                })
                .collect();
            if story && let Some(stories) = stories_by_file.remove(entry.exporting_file.as_str()) {
                for (index, (export, story)) in stories.into_iter().enumerate() {
                    let slug = if index == 0 { "" } else { export };
                    entry.stories.insert(
                        slug.into(),
                        ProvidedStory {
                            name: story.title.clone(),
                            id: story.storybook_id.clone(),
                        },
                    );
                    if index != 0 {
                        entry.rendering.story_hints.insert(
                            slug.into(),
                            story
                                .arg_types
                                .iter()
                                .map(|(key, hint)| (key.clone(), definition_input::hint(hint)))
                                .collect(),
                        );
                    }
                }
            }
            result.entries.push(entry);
        }
    }
    for definition in described.folders {
        let source = definition_input::location(&definition);
        let path = definition.metadata.path.clone().unwrap_or_default();
        result.bindings.insert(
            definition.handle,
            ResolvedDefinition {
                path: path.clone(),
                title: definition
                    .metadata
                    .title
                    .clone()
                    .unwrap_or_else(|| path.clone()),
            },
        );
        result.folders.push(FolderRecord {
            path,
            title: definition.metadata.title,
            order: definition.order,
            hidden: definition.hidden,
            source,
        });
    }
    result
        .issues
        .extend(diagnostics.iter().map(diagnostics::issue));
    tracing::debug!(
        entries = result.entries.len(),
        warnings = result.warnings.len(),
        "JavaScript catalogue definitions prepared"
    );
    Ok(result)
}

/// Handles of the definitions that the unattributed API made: the sidecar reports no
/// source path for them, and they are not the parent of a stories file.
fn unattributed(
    described: &mokly_sidecar::definitions::Definitions,
    files: &[SourceFile],
) -> BTreeSet<String> {
    [
        &described.screens,
        &described.components,
        &described.pages,
        &described.use_cases,
        &described.folders,
    ]
    .into_iter()
    .flatten()
    .filter(|definition| definition.source_path.is_none() && !story(files, &definition.handle))
    .map(|definition| definition.handle.clone())
    .collect()
}

/// Whether a stories file exports the definition handle.
fn story(files: &[SourceFile], handle: &str) -> bool {
    files.iter().any(|file| {
        file.kind == SourceKind::Stories && handle.starts_with(&format!("{}#", file.path))
    })
}

#[cfg(test)]
#[path = "_tests_/definitions_tests.rs"]
mod definitions_tests;
