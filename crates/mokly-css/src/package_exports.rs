//! Select the file of a package export with esbuild's key, target, and path rules.

use std::cmp::Reverse;

use crate::package::Json;
use crate::resolution::Resolution;

/// How the selected key matches the request, with the text that the target receives.
enum Match<'a> {
    Exact,
    Folder(&'a str),
    Pattern(&'a str),
}

/// The outcome of one export lookup under the active conditions.
pub(crate) enum Selection {
    /// The package-relative path of the active target, also when the file is absent. As in
    /// esbuild, the target of a key that ends with a slash can name a `folder`. A target that
    /// only the condition `import` gives cannot, because esbuild does not select it.
    File {
        path: String,
        folder: bool,
    },
    /// An active target is `null` or no package path, so only an array tries its next entry.
    Blocked,
    /// The map, or the path that an active target gives, is not valid, so it gives no file.
    Invalid,
    Unmatched,
}

pub(crate) fn select(exports: &Json, subpath: &str, settings: &Resolution) -> Selection {
    let (value, matched) = match exports {
        Json::Map(entries) if mixed(entries) => return Selection::Invalid,
        Json::Map(entries) if entries.iter().any(|(key, _)| key.starts_with('.')) => {
            match entry(entries, subpath) {
                Some(entry) => entry,
                None => return Selection::Unmatched,
            }
        }
        _ if subpath == "." => (exports, Match::Exact),
        _ => return Selection::Unmatched,
    };
    target(value, &matched, settings)
}

/// esbuild rejects an object with both path keys and conditions, at every depth.
fn mixed(entries: &[(String, Json)]) -> bool {
    entries.iter().any(|(key, _)| key.starts_with('.'))
        && entries.iter().any(|(key, _)| !key.starts_with('.'))
}

/// An exact key wins. Then the longest text before the star or of the folder wins, a
/// pattern wins over a folder, and the longest key wins. The first of equal keys wins.
fn entry<'a>(entries: &'a [(String, Json)], subpath: &'a str) -> Option<(&'a Json, Match<'a>)> {
    if subpath.contains('*') {
        return None;
    }
    if !subpath.ends_with('/')
        && let Some((_, value)) = entries.iter().find(|(key, _)| key == subpath)
    {
        return Some((value, Match::Exact));
    }
    entries
        .iter()
        .filter_map(|(key, value)| {
            let (base, matched) = if let Some((prefix, suffix)) = key.split_once('*') {
                let capture = subpath.strip_prefix(prefix)?.strip_suffix(suffix)?;
                if capture.is_empty() && !suffix.is_empty() {
                    return None;
                }
                (prefix.len(), Match::Pattern(capture))
            } else if key.ends_with('/') {
                (
                    key.len(),
                    Match::Folder(subpath.strip_prefix(key.as_str())?),
                )
            } else {
                return None;
            };
            let folder = matches!(matched, Match::Folder(_));
            Some(((Reverse(base), folder, Reverse(key.len())), value, matched))
        })
        .min_by_key(|(order, _, _)| *order)
        .map(|(_, value, matched)| (value, matched))
}

fn target(value: &Json, matched: &Match<'_>, settings: &Resolution) -> Selection {
    match value {
        Json::Text(path) => mapped(path, matched),
        Json::List(choices) => {
            let mut blocked = choices.is_empty();
            for choice in choices {
                match target(choice, matched, settings) {
                    Selection::Blocked => blocked = true,
                    Selection::Unmatched => {}
                    selected => return selected,
                }
            }
            if blocked {
                Selection::Blocked
            } else {
                Selection::Unmatched
            }
        }
        Json::Map(conditions) if mixed(conditions) => Selection::Blocked,
        Json::Map(conditions) => conditions
            .iter()
            .filter(|(condition, _)| active(condition, settings))
            .map(
                |(condition, value)| match target(value, matched, settings) {
                    selection if blocks(condition, settings) => selection,
                    Selection::File { path, .. } => Selection::File {
                        path,
                        folder: false,
                    },
                    _ => Selection::Unmatched,
                },
            )
            .find(|selection| !matches!(selection, Selection::Unmatched))
            .unwrap_or(Selection::Unmatched),
        Json::Null | Json::Other => Selection::Blocked,
    }
}

fn mapped(path: &str, matched: &Match<'_>) -> Selection {
    if matches!(matched, Match::Folder(rest) if !rest.is_empty()) && !path.ends_with('/') {
        return Selection::Invalid;
    }
    if !path.starts_with("./") || !inside_package(path) {
        return Selection::Blocked;
    }
    let path = match matched {
        Match::Exact => decoded(path),
        Match::Folder(rest) if inside_package(rest) => {
            decoded(&below_package(&format!("{path}{rest}")))
        }
        Match::Pattern(capture) if inside_package(capture) => decoded(&path.replace('*', capture)),
        Match::Folder(_) | Match::Pattern(_) => None,
    };
    let folder = matches!(matched, Match::Folder(_));
    path.map_or(Selection::Invalid, |path| Selection::File { path, folder })
}

/// esbuild checks every segment after the first one, in a target and in a request.
fn inside_package(path: &str) -> bool {
    path.split(['/', '\\'])
        .skip(1)
        .all(|segment| !matches!(segment, "." | ".." | "node_modules"))
}

/// Decode a path as a URL path, where a repeated separator counts once. An escaped separator,
/// a malformed escape, a folder, and the package root are not valid.
fn decoded(path: &str) -> Option<String> {
    let mut parts = path.split('%');
    let mut bytes = parts.next()?.as_bytes().to_vec();
    for part in parts {
        let byte = u8::from_str_radix(part.get(..2)?, 16).ok()?;
        if part.starts_with('+') || matches!(byte, b'/' | b'\\') {
            return None;
        }
        bytes.push(byte);
        bytes.extend_from_slice(&part.as_bytes()[2..]);
    }
    let path = String::from_utf8(bytes).ok()?;
    let segments: Vec<_> = path.split('/').filter(|part| !part.is_empty()).collect();
    (!path.ends_with('/') && segments != ["."]).then(|| segments.join("/"))
}

/// esbuild joins the target of a folder key and the rest of a request below the package
/// folder, so a `..` cannot leave it. The text that replaces a star has no such limit.
fn below_package(path: &str) -> String {
    let mut below = vec!["."];
    for segment in path.split('/') {
        match segment {
            "" | "." => {}
            ".." => below.truncate(below.len().saturating_sub(1).max(1)),
            _ => below.push(segment),
        }
    }
    below.join("/")
}

fn active(condition: &str, settings: &Resolution) -> bool {
    condition == "import" || blocks(condition, settings)
}

/// esbuild applies `import` to a stylesheet import only when the consumer configures it.
fn blocks(condition: &str, settings: &Resolution) -> bool {
    matches!(condition, "style" | "default" | "node")
        || match &settings.conditions {
            Some(conditions) => conditions.iter().any(|name| name == condition),
            None => condition == "module",
        }
}
