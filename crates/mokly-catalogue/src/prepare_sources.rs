//! Source preparation helpers and canonical catalogue order.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;
use std::sync::Arc;

use mokly_model::axes::EntryKind;
use mokly_model::canonical::compare_utf16;
use mokly_model::catalogue::ModelEntry;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::config_types::ResolvedConfig;
use crate::diagnostic::{Code, Issue};
use crate::discovery::{SourceFile, SourceKind};
use crate::documents::front_matter_message;
use crate::input::ParsedEntry;
use crate::locations::at;
use crate::preparation::PreparedCatalogue;
use crate::template_types::Template;
use crate::{parsing, prepare_entry};

/// String-value coordinates for each saved slot, indexed by variant path and slot name.
pub(crate) type SlotOrigins = BTreeMap<String, BTreeMap<String, (usize, usize)>>;

pub(crate) fn append(
    prepared: &mut PreparedCatalogue,
    parsed: ParsedEntry,
    file: &SourceFile,
    config: &ResolvedConfig,
    issues: &mut Vec<Issue>,
    failed: &mut BTreeSet<String>,
    slot_origins: &mut SlotOrigins,
) {
    let kind = match file.kind {
        SourceKind::Screen => EntryKind::Screen,
        SourceKind::Component => EntryKind::Component,
        SourceKind::Page => EntryKind::Page,
        SourceKind::UseCase => EntryKind::UseCase,
        _ => EntryKind::Document,
    };
    let source = at(&file.path, &parsed.text, 0);
    if file.kind == SourceKind::Document
        && let Err(mut issue) =
            parsing::validate_metadata(&parsed.input, &parsed.document, &file.path)
    {
        issue.code = Code::DocumentFrontMatter;
        issue.message = front_matter_message(&file.path, mem::take(&mut issue.message));
        issues.push(issue);
        return;
    }
    let schemes = &prepared.model.color_schemes;
    match prepare_entry::prepare(
        &parsed,
        file,
        &config.roots[file.root_index],
        kind,
        source.clone(),
        schemes,
    ) {
        Ok(result) => {
            let path = result.entries[0].metadata.path.clone();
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
            if kind == EntryKind::Document {
                prepared.documents.insert(path.clone(), parsed.body.clone());
            } else if kind != EntryKind::UseCase {
                prepared.templates.insert(
                    path.clone(),
                    Template {
                        source_path: file.path.clone(),
                        source: parsed.text.clone(),
                        body: parsed.body.clone(),
                        body_offset: parsed.body_offset,
                        page: kind == EntryKind::Page,
                    },
                );
            }
            for (index, variant) in parsed.input.variants.iter().enumerate() {
                if let Some(slug) = variant.get("slug").and_then(serde_json::Value::as_str) {
                    let variant_path = format!("{path}/{slug}");
                    let fragments = prepare_entry::slot_fragments(variant)
                        .into_iter()
                        .map(|(name, body)| {
                            let pointer = format!("/variants/{index}/slots/{name}");
                            let positions = &parsed.document.positions;
                            if let Some(origin) = positions.scalar(&pointer) {
                                slot_origins
                                    .entry(variant_path.clone())
                                    .or_default()
                                    .insert(name.clone(), origin);
                            }
                            let source = positions
                                .get(&pointer)
                                .cloned()
                                .unwrap_or_else(|| source.clone());
                            (name, crate::template_types::SavedSlot { body, source })
                        })
                        .collect();
                    prepared.slot_fragments.insert(variant_path, fragments);
                }
            }
            prepared.model.entries.extend(result.entries);
            prepared.warnings.extend(result.warnings);
            issues.extend(result.issues);
        }
        Err(issue) => issues.push(issue),
    }
}

pub(crate) fn canonical_order(entries: &mut Vec<ModelEntry>) {
    let mut groups = Vec::new();
    let mut variants = BTreeMap::<String, Vec<ModelEntry>>::new();
    for entry in std::mem::take(entries) {
        if let Some(parent) = &entry.metadata.variant_of {
            variants.entry(parent.clone()).or_default().push(entry);
        } else {
            groups.push(entry);
        }
    }
    groups.sort_by(|a, b| {
        a.content
            .kind()
            .cmp(&b.content.kind())
            .then_with(|| compare_utf16(&a.metadata.path, &b.metadata.path))
    });
    for parent in groups {
        let children = variants.remove(&parent.metadata.path).unwrap_or_default();
        entries.push(parent);
        entries.extend(children);
    }
}

pub(crate) fn duplicate_indices(files: &[SourceFile]) -> Vec<Issue> {
    let mut directories = BTreeMap::<String, String>::new();
    let mut issues = Vec::new();
    for file in files
        .iter()
        .filter(|file| !file.excluded && file.kind == SourceKind::Document)
    {
        let name = file.path.rsplit('/').next().unwrap_or(&file.path);
        if !name.eq_ignore_ascii_case("readme.md") && !name.eq_ignore_ascii_case("index.md") {
            continue;
        }
        let directory = file
            .path
            .rsplit_once('/')
            .map_or("", |(directory, _)| directory)
            .to_owned();
        if let Some(first) = directories.insert(directory.clone(), name.into()) {
            let message = MessageText::from(fixed!("directory "))
                .input(directory)
                .fixed(fixed!(" has two index documents: "))
                .input(first)
                .fixed(fixed!(" and "))
                .input(name);
            issues.push(Issue::new(Code::DuplicateIndex, message));
        }
    }
    issues
}
