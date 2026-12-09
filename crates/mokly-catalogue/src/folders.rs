//! Validate folder records against final entry paths and non-variant children.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::catalogue::{FolderRecord, ModelEntry};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic::{Code, Issue};
use crate::identity::{list, location};

pub(crate) fn validate(records: &[FolderRecord], entries: &[ModelEntry]) -> Vec<Issue> {
    let mut groups: BTreeMap<String, Vec<&FolderRecord>> = BTreeMap::new();
    let mut issues = Vec::new();
    for record in records {
        groups
            .entry(record.path.to_ascii_lowercase())
            .or_default()
            .push(record);
    }
    for group in groups.values().filter(|group| group.len() > 1) {
        issues.push(list(
            Code::DuplicateFolder,
            MessageText::from(fixed!("folder "))
                .input(&group[0].path)
                .fixed(fixed!(" is defined twice:")),
            group
                .iter()
                .map(|record| location(&record.source))
                .collect(),
        ));
    }
    for record in records {
        let path = &record.path;
        let prefix = if path.is_empty() {
            String::new()
        } else {
            format!("{path}/")
        };
        let mut children = BTreeSet::new();
        let mut own = None;
        for entry in entries
            .iter()
            .filter(|entry| entry.metadata.variant_of.is_none())
        {
            if entry.metadata.path == *path && entry.metadata.is_index {
                own = Some(entry);
            }
            if let Some(rest) = entry
                .metadata
                .path
                .strip_prefix(&prefix)
                .filter(|rest| !rest.is_empty())
                && let Some(slug) = rest.split('/').next()
            {
                children.insert(slug);
            }
        }
        let at = location(&record.source);
        if children.is_empty() && own.is_none() {
            let message = at
                .fixed(fixed!(" describes folder "))
                .input(path)
                .fixed(fixed!(", but no entry is below it"));
            issues.push(Issue::new(Code::UnusedFolder, message).at(record.source.clone()));
            continue;
        }
        for slug in record
            .order
            .iter()
            .flatten()
            .filter(|slug| slug.as_str() != "...")
        {
            if !children.contains(slug.as_str()) {
                let message = at
                    .clone()
                    .fixed(fixed!(": order names "))
                    .input(slug)
                    .fixed(fixed!(", which is not a child of "))
                    .input(path);
                issues
                    .push(Issue::new(Code::UnknownFolderChild, message).at(record.source.clone()));
            }
        }
    }
    issues
}
