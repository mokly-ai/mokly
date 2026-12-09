//! Validate authored move hints without inferring comparison pairs.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::catalogue::{ModelEntry, SourceLocation};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::paths::is_entry_path;

use crate::diagnostic::{Code, Issue};
use crate::identity::{invalid_path, list, location};

pub(crate) fn validate(entries: &[ModelEntry]) -> Vec<Issue> {
    let current: BTreeSet<_> = entries
        .iter()
        .map(|entry| entry.metadata.path.to_ascii_lowercase())
        .collect();
    let mut prior: BTreeMap<String, Vec<&ModelEntry>> = BTreeMap::new();
    let mut issues = Vec::new();
    for entry in entries {
        let Some(path) = &entry.metadata.moved_from else {
            continue;
        };
        let source = entry
            .metadata
            .moved_from_source
            .as_ref()
            .unwrap_or(&entry.metadata.source);
        if !is_entry_path(path) {
            issues.push(invalid_path(path, fixed!("movedFrom"), source));
            continue;
        }
        let lower = path.to_ascii_lowercase();
        if lower == entry.metadata.path.to_ascii_lowercase() {
            let message = moved_from(source, path).fixed(fixed!(" equals the entry's own path"));
            issues.push(Issue::new(Code::InvalidMovedFrom, message).at(source.clone()));
        } else if current.contains(&lower) {
            let message = moved_from(source, path).fixed(fixed!(" names a current entry"));
            issues.push(Issue::new(Code::MovedFromCurrent, message).at(source.clone()));
        }
        prior.entry(lower).or_default().push(entry);
    }
    for group in prior.values().filter(|group| group.len() > 1) {
        issues.push(list(
            Code::DuplicateMovedFrom,
            MessageText::from(fixed!("movedFrom "))
                .input(group[0].metadata.moved_from.as_deref().unwrap_or(""))
                .fixed(fixed!(" is declared twice:")),
            group
                .iter()
                .map(|entry| location(&entry.metadata.source))
                .collect(),
        ));
    }
    issues
}

/// The start of a message about the authored `movedFrom` path of an entry.
fn moved_from(source: &SourceLocation, path: &str) -> MessageText {
    location(source).fixed(fixed!(": movedFrom ")).input(path)
}
