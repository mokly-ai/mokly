//! List the files that an `extends` value can select, as the sidecar's module graph does.

use std::path::{Path, PathBuf};

use serde_json::{Map, Value};

use crate::lookup_roots;
use crate::workspace_files::{SideFiles, joined};

/// A file that an `extends` value can select. A present file of a certain form ends the lookup.
struct Candidate {
    file: PathBuf,
    certain: bool,
}

/// Whether an `extends` value names a file by its path, not by its package.
pub(crate) fn names_path(reference: &str) -> bool {
    Path::new(reference).is_absolute()
        || matches!(reference, "." | "..")
        || reference.starts_with("./")
        || reference.starts_with("../")
}

/// Find each present base file up to the first certain one, or nothing for a value that
/// Mokly cannot read.
pub(crate) fn bases(
    files: SideFiles<'_>,
    reference: &str,
    directory: &Path,
) -> Option<Vec<PathBuf>> {
    let mut present = Vec::new();
    let mut found = |candidates: Vec<Candidate>| {
        for Candidate { file, certain } in candidates {
            if files.find(&file).is_some() {
                present.push(file);
                if certain {
                    return true;
                }
            }
        }
        false
    };
    if names_path(reference) {
        let suffix = if matches!(reference, "." | "..") {
            "/tsconfig.json"
        } else {
            ""
        };
        let file = located(directory, &format!("{reference}{suffix}"))?;
        let mut candidates = vec![Candidate {
            file: file.clone(),
            certain: true,
        }];
        if !file.to_string_lossy().ends_with(".json") {
            candidates.push(Candidate {
                file: suffixed(&file),
                certain: true,
            });
        }
        found(candidates);
        return Some(present);
    }
    let name = package_name(reference)?;
    for root in lookup_roots::package_folders(directory, files.repo, files.settings) {
        if found(installed(files, &root, reference, name)?) {
            break;
        }
    }
    Some(present)
}

/// The candidates of one `node_modules` folder.
fn installed(
    files: SideFiles<'_>,
    root: &Path,
    reference: &str,
    name: &str,
) -> Option<Vec<Candidate>> {
    let package = joined(root, name);
    let manifest = match files.find(&package.join("package.json")) {
        Some(file) => serde_json::from_str::<Value>(&files.text(&file)?)
            .ok()
            .filter(Value::is_object),
        None => None,
    };
    let field = |name| manifest.as_ref().and_then(|manifest| manifest.get(name));
    let mut candidates = Vec::new();
    let requested = format!(".{}", &reference[name.len()..]);
    if let Some(exports) = field("exports").filter(|exports| exported(exports, &requested)) {
        let mut targets = Vec::new();
        export_targets(exports, &requested, None, 0, &mut targets)?;
        for target in targets {
            if target.contains('%') {
                return None;
            }
            let file = joined(&package, &target);
            candidates.push(Candidate {
                file,
                certain: false,
            });
        }
    }
    let declared = field("tsconfig")
        .and_then(Value::as_str)
        .filter(|field| !field.is_empty());
    let mut bases = vec![(located(root, reference)?, declared.is_none())];
    if let Some(field) = declared {
        let file = located(&package, field)?;
        if file == bases[0].0 {
            bases[0].1 = true;
        }
        bases.push((file, true));
    }
    for (base, certain) in bases {
        for file in [base.join("tsconfig.json"), base.clone(), suffixed(&base)] {
            candidates.push(Candidate { file, certain });
        }
    }
    Some(candidates)
}

/// Whether a map can apply to the request. A map without subpath keys describes the package root.
fn exported(exports: &Value, requested: &str) -> bool {
    requested == "."
        || exports
            .as_object()
            .is_some_and(|entries| entries.keys().any(|key| key.starts_with('.')))
}

/// The part of the request that a matched key leaves for its targets.
#[derive(Clone, Copy)]
enum Tail<'a> {
    Exact,
    Pattern(&'a str),
    Folder(&'a str),
}

/// Collect every target of the matching keys under each condition, or nothing for a map
/// that Mokly cannot walk.
fn export_targets(
    value: &Value,
    requested: &str,
    matched: Option<Tail<'_>>,
    depth: usize,
    targets: &mut Vec<String>,
) -> Option<()> {
    if depth > 32 {
        return None;
    }
    match value {
        Value::Null => {}
        Value::String(target) => targets.push(match matched {
            None if target.contains('*') => return None,
            None | Some(Tail::Exact) => target.clone(),
            Some(Tail::Pattern(tail)) => target.replace('*', tail),
            Some(Tail::Folder(tail)) => format!("{target}{tail}"),
        }),
        Value::Array(choices) => {
            for choice in choices {
                export_targets(choice, requested, matched, depth + 1, targets)?;
            }
        }
        Value::Object(entries) => {
            let selected = selected_folder(entries, requested);
            for (key, target) in entries {
                let matched = if !key.starts_with(['.', '#']) {
                    matched
                } else {
                    let tail = match key.split_once('*') {
                        Some((_, suffix)) if suffix.contains('*') => return None,
                        Some((prefix, suffix)) => {
                            captured(requested, prefix, suffix).map(Tail::Pattern)
                        }
                        None if key.ends_with('/') => {
                            (selected == Some(key)).then(|| Tail::Folder(&requested[key.len()..]))
                        }
                        None => (key == requested).then_some(Tail::Exact),
                    };
                    let Some(tail) = tail else { continue };
                    Some(tail)
                };
                export_targets(target, requested, matched, depth + 1, targets)?;
            }
        }
        Value::Bool(_) | Value::Number(_) => return None,
    }
    Some(())
}

/// The folder key that a request selects, when no exact key or longer pattern precedes it.
fn selected_folder<'a>(entries: &'a Map<String, Value>, requested: &str) -> Option<&'a String> {
    if !requested.ends_with('/') && entries.contains_key(requested) {
        return None;
    }
    let mut selected: Option<(&String, (usize, bool, usize))> = None;
    for key in entries.keys() {
        let (matches, prefix, pattern) = match key.split_once('*') {
            Some((prefix, suffix)) => (
                captured(requested, prefix, suffix).is_some()
                    && (suffix.is_empty() || requested.len() >= key.len()),
                prefix.len(),
                true,
            ),
            None => (
                key.ends_with('/') && requested.starts_with(key.as_str()),
                key.len(),
                false,
            ),
        };
        let order = (prefix, pattern, key.len());
        if matches && selected.is_none_or(|(_, current)| order > current) {
            selected = Some((key, order));
        }
    }
    selected
        .map(|(key, _)| key)
        .filter(|key| !key.contains('*'))
}

fn captured<'a>(requested: &'a str, prefix: &str, suffix: &str) -> Option<&'a str> {
    requested.strip_prefix(prefix)?.strip_suffix(suffix)
}

/// The package of a reference, or nothing for a name that readers can take in different ways.
fn package_name(reference: &str) -> Option<&str> {
    if reference.contains(['\\', '%']) {
        return None;
    }
    let slashes = reference.starts_with('@').into();
    let name = reference
        .match_indices('/')
        .nth(slashes)
        .map_or(reference, |(end, _)| &reference[..end]);
    let named = match name.strip_prefix('@') {
        Some(scoped) => scoped
            .split_once('/')
            .is_some_and(|(_, name)| !name.is_empty()),
        None => !name.is_empty() && !name.starts_with('.'),
    };
    named.then_some(name)
}

/// Form the path of a written value. An absolute value keeps its text, so a value that the
/// filesystem and a text rule can read in different ways gives nothing.
fn located(directory: &Path, value: &str) -> Option<PathBuf> {
    if !Path::new(value).is_absolute() {
        return Some(joined(directory, value));
    }
    let separators: &[char] = if cfg!(windows) { &['/', '\\'] } else { &['/'] };
    value
        .split(separators)
        .skip(1)
        .all(|segment| !matches!(segment, "" | "." | ".."))
        .then(|| value.into())
}

fn suffixed(file: &Path) -> PathBuf {
    let mut file = file.as_os_str().to_owned();
    file.push(".json");
    file.into()
}
