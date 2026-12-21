//! The workspaces that a Yarn project reads.
//!
//! Yarn reads the manifest of each folder that a `workspaces` pattern of the
//! project root names, and Yarn Berry also reads the workspaces that each of
//! those manifests lists. A manifest that Yarn reads needs the Yarn path
//! rules, so this reading can name too many folders but never too few:
//!
//! - A leading `!` is a character of the first name. Yarn Berry reads it as
//!   an exclusion, which names no folder, and Yarn Classic reads it as a
//!   character of the name.
//! - Names compare without ASCII letter case, `*` and `?` also match a
//!   leading dot, and a name with `**` matches any number of folder names. A
//!   name outside ASCII, or with a `~` or a trailing dot or space, matches
//!   every name, because a file system can read it as another spelling.
//! - From an empty or `.` name, or from the first name with a brace, a
//!   bracket, a parenthesis, or a `|`, the pattern names every folder below.
//!   So no brace expands, and the work grows with the product of the pattern
//!   and path lengths.
//! - A pattern that can climb with `..` names the highest folder that it can
//!   reach and every manifest folder below it. Each `..` climbs one folder,
//!   and a brace can join two dots into `..`, so with a brace each dot counts.
//!
//! `workspace_patterns` refuses a pattern with a backslash or a leading `/`
//! before any install, so this reading needs no rule for them.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;
use std::ops::Bound;

use crate::ancestor_roots;
use crate::manifest::Manifest;

/// The folders that one `workspaces` pattern names.
enum Reach {
    /// The folder this many levels above the manifest, and every manifest
    /// folder below it.
    Above(usize),
    /// The folders below the manifest whose names match these parts.
    Below(Vec<Part>),
}

/// One part of a pattern below the manifest folder.
enum Part {
    /// One folder name in lowercase, with the `*` and `?` wildcards.
    Name(String),
    /// Any number of folder names, also none.
    Folders,
}

/// The manifest folders other than `root` that the Yarn project at `root`
/// reads as workspaces, with the nested workspaces of each one.
pub(crate) fn members<'a>(
    root: &'a str,
    manifests: &'a BTreeMap<String, Manifest>,
) -> BTreeSet<&'a str> {
    let mut members = BTreeSet::new();
    let mut covered = BTreeSet::new();
    let mut pending = vec![root];
    while let Some(folder) = pending.pop() {
        let Some(manifest) = manifests.get(folder) else {
            continue;
        };
        let reaches = manifest
            .workspaces()
            .iter()
            .map(|pattern| reach(pattern))
            .collect::<Vec<_>>();
        let climb = reaches
            .iter()
            .filter_map(|reach| match reach {
                Reach::Above(levels) => Some(*levels),
                Reach::Below(_) => None,
            })
            .max();
        let base = match climb {
            Some(levels) => ancestor_roots::directories(folder)
                .into_iter()
                .nth(levels)
                .unwrap_or_default(),
            None => folder.to_owned(),
        };
        if ancestor_roots::directories(&base)
            .iter()
            .any(|done| covered.contains(done))
        {
            continue;
        }
        let prefix = below(&base);
        let inside = below(folder);
        let top = climb
            .and_then(|_| manifests.get_key_value(base.as_str()))
            .map(|(candidate, _)| candidate.as_str());
        let candidates = manifests
            .range::<str, _>((Bound::Included(prefix.as_str()), Bound::Unbounded))
            .map(|(candidate, _)| candidate.as_str())
            .take_while(|candidate| candidate.starts_with(prefix.as_str()));
        let mut all = true;
        for candidate in top.into_iter().chain(candidates) {
            if candidate == root || candidate == folder || members.contains(candidate) {
                continue;
            }
            let named = climb.is_some()
                || candidate
                    .strip_prefix(inside.as_str())
                    .is_some_and(|relative| {
                        let names = relative.split('/').collect::<Vec<_>>();
                        reaches.iter().any(
                            |reach| matches!(reach, Reach::Below(parts) if fits(parts, &names)),
                        )
                    });
            if named {
                members.insert(candidate);
                pending.push(candidate);
            } else {
                all = false;
            }
        }
        if all {
            covered.insert(base);
        }
    }
    members
}

/// Read one `workspaces` pattern of a manifest.
fn reach(pattern: &str) -> Reach {
    let mut rest = pattern;
    while let Some(next) = rest.strip_prefix("./") {
        rest = next;
    }
    let rest = rest.trim_end_matches('/');
    let climbs = if rest.contains(['{', '}']) {
        rest.matches('.').count()
    } else {
        rest.matches("..").count()
    };
    if climbs > 0 {
        return Reach::Above(climbs);
    }
    let mut parts = Vec::new();
    for name in rest.split('/') {
        if name.is_empty() || name == "." || name.contains(['{', '}', '[', ']', '(', ')', '|']) {
            parts.push(Part::Folders);
            break;
        }
        parts.push(if name.contains("**") {
            Part::Folders
        } else {
            Part::Name(name.to_ascii_lowercase())
        });
    }
    Reach::Below(parts)
}

/// The prefix of the paths below `folder`.
fn below(folder: &str) -> String {
    if folder.is_empty() {
        String::new()
    } else {
        format!("{folder}/")
    }
}

/// Whether the folder names below a manifest folder match all parts.
fn fits(parts: &[Part], names: &[&str]) -> bool {
    let mut reached = vec![true];
    reached.resize(names.len() + 1, false);
    for part in parts {
        reached = match part {
            Part::Folders => reached
                .iter()
                .scan(false, |seen, here| {
                    *seen |= *here;
                    Some(*seen)
                })
                .collect(),
            Part::Name(pattern) => iter::once(false)
                .chain(
                    reached
                        .iter()
                        .zip(names)
                        .map(|(here, name)| *here && matches(pattern, name)),
                )
                .collect(),
        };
    }
    reached.last().copied().unwrap_or(false)
}

/// Whether one folder name matches one pattern name, without ASCII letter
/// case.
fn matches(pattern: &str, name: &str) -> bool {
    aliased(pattern)
        || aliased(name)
        || wildcard(pattern.as_bytes(), name.to_ascii_lowercase().as_bytes())
}

/// Whether a file system can read `name` as another spelling: through letter
/// case or a normal form outside ASCII, a Windows short name, or a trailing
/// dot or space that Windows drops.
fn aliased(name: &str) -> bool {
    !name.is_ascii() || name.contains('~') || name.ends_with(['.', ' '])
}

/// Match the `*` and `?` wildcards over the bytes of one ASCII name.
fn wildcard(pattern: &[u8], name: &[u8]) -> bool {
    let (mut at, mut read) = (0, 0);
    let mut star = None;
    while read < name.len() {
        match pattern.get(at) {
            Some(b'*') => {
                star = Some((at, read));
                at += 1;
            }
            Some(byte) if *byte == b'?' || name.get(read) == Some(byte) => {
                at += 1;
                read += 1;
            }
            _ => {
                let Some((star_at, star_read)) = star else {
                    return false;
                };
                star = Some((star_at, star_read + 1));
                at = star_at + 1;
                read = star_read + 1;
            }
        }
    }
    pattern
        .get(at..)
        .is_some_and(|rest| rest.iter().all(|byte| *byte == b'*'))
}
