//! Canonical resource references retain query and fragment while removing relative spelling.

use std::collections::BTreeMap;

use mokly_css::syntax;
use mokly_graph::urls::local_target;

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
    let end = match source.addresses {
        None => None,
        Some(Addresses::Resolved) => Some(ROUTE_END),
        Some(Addresses::Written) => return value.into(),
        Some(Addresses::Digested) => return digest(value, source),
    };
    match local_target(source.route, value) {
        Ok(Some(route)) => {
            let mut address = source.aliases.get(&route).cloned().unwrap_or(route);
            address.extend(end);
            address.push_str(value.find(['?', '#']).map_or("", |index| &value[index..]));
            address
        }
        _ => value.into(),
    }
}

/// The bytes that a URL loads. A stylesheet has no part here, because its digest also reads
/// the addresses inside it.
fn digest(value: &str, source: Source<'_>) -> String {
    match local_target(source.route, value) {
        Ok(Some(route)) if !route.ends_with(".css") => {
            source.aliases.get(&route).cloned().unwrap_or_default()
        }
        _ => String::new(),
    }
}

pub(crate) fn css(value: &str, source: Source<'_>) -> String {
    let references = match source.addresses {
        Some(Addresses::Written) => return value.into(),
        _ => syntax::references(value),
    };
    if !references.is_empty() && matches!(source.addresses, Some(Addresses::Digested)) {
        return String::new();
    }
    let mut result = value.to_owned();
    for reference in references.into_iter().rev() {
        let normalized = url(&reference.value, source);
        let escaped = normalized.replace('\\', "\\\\").replace('"', "\\\"");
        if result.get(reference.start..reference.end).is_some() {
            result.replace_range(
                reference.start..reference.end,
                &format!("url(\"{escaped}\")"),
            );
        }
    }
    result
}

pub(crate) fn srcset(value: &str, source: Source<'_>) -> String {
    match source.addresses {
        Some(Addresses::Written) => return value.into(),
        Some(Addresses::Digested) => return String::new(),
        Some(Addresses::Resolved) | None => {}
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
