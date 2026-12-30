//! Canonical resource references retain query and fragment while removing relative spelling.

use std::collections::BTreeMap;

use mokly_css::syntax;
use mokly_graph::urls::{decode_path, local_target};

use crate::embedded_material::Addresses;

/// Ends the route of a URL in a `srcdoc` document. A route can hold a decoded `?`, `#`, or
/// space, and parsed HTML never holds this character, so no other URL reads the same.
const ROUTE_END: char = '\0';

/// Where the references of one document resolve.
#[derive(Clone, Copy)]
pub(crate) struct Source<'a> {
    pub(crate) route: &'a str,
    pub(crate) aliases: &'a BTreeMap<String, String>,
    /// Present only for a `srcdoc` document.
    pub(crate) addresses: Option<Addresses>,
}

pub(crate) fn url(value: &str, source: Source<'_>) -> String {
    let embedded = match source.addresses {
        None => false,
        Some(Addresses::Resolved) => true,
        Some(Addresses::Written) => return value.into(),
        Some(Addresses::Omitted) => return String::new(),
    };
    match local_target(source.route, value) {
        Ok(Some(route)) => {
            let end = value.find(['?', '#']).unwrap_or(value.len());
            let (path, suffix) = value.split_at(end);
            let mut address = if embedded && names_directory(path) {
                format!("{route}/")
            } else {
                source.aliases.get(&route).cloned().unwrap_or(route)
            };
            if embedded {
                address.push(ROUTE_END);
            }
            address.push_str(suffix);
            address
        }
        _ => value.into(),
    }
}

/// Whether a browser asks for a directory, although the route reads like that of a file.
fn names_directory(path: &str) -> bool {
    decode_path(path).is_ok_and(|path| matches!(path.rsplit('/').next(), Some("." | "..")))
}

pub(crate) fn css(value: &str, source: Source<'_>) -> String {
    if matches!(source.addresses, Some(Addresses::Written)) {
        return value.into();
    }
    let mut references = syntax::references(value);
    references.sort_by_key(|reference| reference.start);
    let mut result = String::with_capacity(value.len());
    let mut copied = 0;
    for reference in references {
        let Some(before) = value.get(copied..reference.start) else {
            continue;
        };
        let normalized = url(&reference.value, source);
        let escaped = normalized.replace('\\', "\\\\").replace('"', "\\\"");
        result.push_str(before);
        result.push_str(&format!("url(\"{escaped}\")"));
        copied = reference.end;
    }
    result.push_str(value.get(copied..).unwrap_or_default());
    result
}

pub(crate) fn srcset(value: &str, source: Source<'_>) -> String {
    if matches!(source.addresses, Some(Addresses::Written)) {
        return value.into();
    }
    let mut rest = value;
    let mut candidates = Vec::new();
    while !rest.trim_start().is_empty() {
        rest = rest.trim_start_matches(|character: char| {
            character.is_ascii_whitespace() || character == ','
        });
        let end = rest
            .find(|character: char| character.is_ascii_whitespace())
            .unwrap_or(rest.len());
        let target = &rest[..end];
        rest = &rest[end..];
        let target = target.trim_end_matches(',');
        if target.is_empty() {
            continue;
        }
        let normalized = url(target, source);
        if value[..value.len() - rest.len()].ends_with(',') {
            candidates.push(normalized);
            continue;
        }
        let (descriptors, remaining) = rest.split_once(',').unwrap_or((rest, ""));
        let descriptors = descriptors
            .split_ascii_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        candidates.push(if descriptors.is_empty() {
            normalized
        } else {
            format!("{normalized} {descriptors}")
        });
        rest = remaining;
    }
    candidates.join(", ")
}
