//! Path derivation, index collapse, and catalogue-wide identity collisions.

use std::collections::BTreeMap;
use std::path::Path;

use mokly_model::canonical::compare_utf16;
use mokly_model::catalogue::{EntryContent, ModelEntry, SourceLocation};
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::paths::{is_entry_path, is_path_segment};

use crate::config_types::ResolvedRoot;
use crate::diagnostic::{Code, Issue};
use crate::discovery::{SourceFile, SourceKind};
use crate::input::EntryInput;

pub(crate) fn folder_path(root: &ResolvedRoot, directory: &Path) -> String {
    let mut segments = Vec::new();
    if let Some(prefix) = &root.input.path {
        segments.push(prefix.clone());
    }
    let relative = directory.strip_prefix(&root.directory).unwrap_or(directory);
    for part in relative.components() {
        let name = part.as_os_str().to_string_lossy();
        if !root
            .input
            .transparent
            .iter()
            .flatten()
            .any(|transparent| transparent == name.as_ref())
        {
            segments.push(name.into_owned());
        }
    }
    segments.join("/")
}

pub(crate) fn derive(
    input: &EntryInput,
    file: &SourceFile,
    root: &ResolvedRoot,
    source: &SourceLocation,
) -> Result<(String, bool), Issue> {
    let name = file
        .absolute
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    let suffix = match file.kind {
        SourceKind::Screen => ".screen.html",
        SourceKind::Component => ".component.html",
        SourceKind::Page => ".page.html",
        SourceKind::UseCase => ".use-case.yaml",
        _ => "",
    };
    let leaf = input.slug.clone().unwrap_or_else(|| {
        if suffix.is_empty() {
            name.split('.').next().unwrap_or("").into()
        } else {
            name.strip_suffix(suffix).unwrap_or(name).into()
        }
    });
    let is_index = if file.kind == SourceKind::Document {
        name.eq_ignore_ascii_case("readme.md") || name.eq_ignore_ascii_case("index.md")
    } else {
        leaf == "index"
    };
    if let Some(slug) = &input.slug {
        segment(slug, fixed!("slug"), source)?;
    }
    if let Some(path) = &input.path {
        if !is_entry_path(path) {
            return Err(invalid_path(path, fixed!("path"), source));
        }
        return Ok((path.clone(), is_index));
    }
    if !is_index {
        segment(&leaf, fixed!("file name"), source)?;
    }
    let directory = file.absolute.parent().unwrap_or(&root.directory);
    let path = folder_path(root, directory);
    for segment_name in path.split('/').filter(|name| !name.is_empty()) {
        segment(segment_name, fixed!("directory name"), source)?;
    }
    let path = if is_index {
        path
    } else if path.is_empty() {
        leaf
    } else {
        format!("{path}/{leaf}")
    };
    if path.is_empty() {
        let message =
            location(source).fixed(fixed!(" has no folder to be the index of; give it a path"));
        return Err(Issue::new(Code::RootIndex, message).at(source.clone()));
    }
    if !is_entry_path(&path) {
        return Err(invalid_path(&path, fixed!("path"), source));
    }
    Ok((path, is_index))
}

/// Check one path segment. `field` names its source, such as `slug`.
pub(crate) fn segment(value: &str, field: Fixed, source: &SourceLocation) -> Result<(), Issue> {
    if is_path_segment(value) {
        Ok(())
    } else {
        let message = field_value(source, field, value).fixed(fixed!(
            " is not a valid path segment; use letters, digits, hyphens and underscores"
        ));
        Err(Issue::new(Code::InvalidSegment, message).at(source.clone()))
    }
}

/// The issue of an invalid entry path. `field` names its source, such as
/// `movedFrom`.
pub(crate) fn invalid_path(value: &str, field: Fixed, source: &SourceLocation) -> Issue {
    let message = field_value(source, field, value).fixed(fixed!(" is not a valid path"));
    Issue::new(Code::InvalidPath, message).at(source.clone())
}

/// The start of a message about an authored path value: its location, the
/// field, and the value as a JSON string.
fn field_value(source: &SourceLocation, field: Fixed, value: &str) -> MessageText {
    location(source)
        .fixed(fixed!(": "))
        .fixed(field)
        .fixed(fixed!(" \""))
        .escaped_input(value, Escape::JsonValue)
        .fixed(fixed!("\""))
}

/// The source of an entry in messages: its path, and the name of its export
/// when a module gives it. Both are input.
pub(crate) fn location(source: &SourceLocation) -> MessageText {
    let path = MessageText::new().input(&source.path);
    match &source.export {
        Some(name) => path.fixed(fixed!(" export ")).input(name),
        None => path,
    }
}

pub(crate) fn collisions(entries: &[ModelEntry]) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut paths: BTreeMap<String, Vec<&ModelEntry>> = BTreeMap::new();
    for entry in entries {
        paths
            .entry(entry.metadata.path.to_ascii_lowercase())
            .or_default()
            .push(entry);
    }
    let mut reported = std::collections::BTreeSet::new();
    for group in paths.values().filter(|group| group.len() > 1) {
        let first = &group[0].metadata.path;
        let directory = Path::new(&group[0].metadata.source.path).parent();
        if group.iter().all(|entry| {
            entry.metadata.is_index
                && matches!(entry.content, EntryContent::Document { .. })
                && Path::new(&entry.metadata.source.path).parent() == directory
        }) {
            continue;
        }
        let second = group.iter().find(|entry| entry.metadata.path != *first);
        let (code, message) = match second {
            Some(second) => (
                Code::CaseCollision,
                differ_by_case(first, &second.metadata.path),
            ),
            None => (Code::DuplicatePath, defined_twice(first)),
        };
        issues.push(list(
            code,
            message,
            group
                .iter()
                .map(|entry| location(&entry.metadata.source))
                .collect(),
        ));
        reported.insert(first.to_ascii_lowercase());
    }
    let by_path: BTreeMap<_, _> = entries
        .iter()
        .map(|entry| (entry.metadata.path.to_ascii_lowercase(), entry))
        .collect();
    let mut folders: BTreeMap<String, (&str, &ModelEntry)> = BTreeMap::new();
    for entry in entries {
        let mut prefix = entry.metadata.path.as_str();
        while let Some((parent, _)) = prefix.rsplit_once('/') {
            let lower = parent.to_ascii_lowercase();
            if let Some((spelling, earlier)) = folders.get(&lower) {
                if *spelling != parent && reported.insert(lower.clone()) {
                    issues.push(list(
                        Code::CaseCollision,
                        differ_by_case(spelling, parent),
                        vec![
                            location(&earlier.metadata.source),
                            location(&entry.metadata.source),
                        ],
                    ));
                }
            } else {
                folders.insert(lower.clone(), (parent, entry));
            }
            if let Some(owner) = by_path.get(&lower) {
                let valid_variant = entry.metadata.variant_of.as_deref() == Some(parent);
                let spelling = &owner.metadata.path;
                let case_collision = spelling != parent;
                if (case_collision || !owner.metadata.is_index && !valid_variant)
                    && reported.insert(lower)
                {
                    let (code, heading) = if case_collision {
                        (Code::CaseCollision, differ_by_case(spelling, parent))
                    } else {
                        (Code::DuplicatePath, defined_twice(parent))
                    };
                    issues.push(list(
                        code,
                        heading,
                        vec![
                            location(&owner.metadata.source),
                            location(&entry.metadata.source),
                        ],
                    ));
                }
            }
            prefix = parent;
        }
    }
    issues
}

/// The heading of two entry paths that differ only by letter case.
fn differ_by_case(first: &str, second: &str) -> MessageText {
    MessageText::from(fixed!("paths "))
        .input(first)
        .fixed(fixed!(" and "))
        .input(second)
        .fixed(fixed!(" differ only by letter case:"))
}

/// The heading of an entry path that two sources define.
fn defined_twice(path: &str) -> MessageText {
    MessageText::from(fixed!("path "))
        .input(path)
        .fixed(fixed!(" is defined twice:"))
}

/// A list issue: the heading, then each location on its own line, indented by
/// two spaces and sorted by UTF-16 code units. Each line break and indent is
/// fixed, and each location keeps its parts. The sort joins the text of each
/// location once.
pub(crate) fn list(code: Code, heading: MessageText, locations: Vec<MessageText>) -> Issue {
    let mut keyed: Vec<(String, MessageText)> = locations
        .into_iter()
        .map(|location| (location.joined(), location))
        .collect();
    keyed.sort_by(|(a, _), (b, _)| compare_utf16(a, b));
    let message = keyed.into_iter().fold(heading, |message, (_, location)| {
        message.fixed(fixed!("\n  ")).append(location)
    });
    Issue::new(code, message)
}
