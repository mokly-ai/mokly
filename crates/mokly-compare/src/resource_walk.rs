//! Walk the references of both views of a move together, and compare the files at each place.

use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_graph::resource_reach::ResourceReach;
use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::material::mapped;
use crate::resource_memo::ResourceMemo;

/// The files of a moved view next to the files that take their place in the other view. An
/// entry that did not move has none.
#[derive(Default)]
pub(crate) struct ResourcePairs {
    /// Each base file with the one current file that replaces it.
    pub(crate) aliases: BTreeMap<String, String>,
    /// The aliases and the equal files behind one address of two paired files. The two views
    /// compare their references through this map.
    pub(crate) addresses: BTreeMap<String, String>,
    /// Whether both views load equal files at each place. A file with unknown bytes gives no
    /// difference, so this alone never proves a move.
    pub(crate) equal: bool,
    /// The files that differ behind one address of two equal files, and that no alias pairs.
    pub(crate) changes: BTreeSet<Place>,
}

/// One place that both views load a file from.
#[derive(Clone, Eq, Ord, PartialEq, PartialOrd)]
pub(crate) struct Place {
    pub(crate) before: String,
    pub(crate) after: String,
    /// The current path of the component that supplies the reference, or none for the entry.
    pub(crate) component: Option<String>,
    /// The instance of the component in each view.
    pub(crate) instances: [Option<String>; 2],
}

/// Pair the references that the two views write, through the address map. Files with equal bytes
/// write the same addresses, so the files behind one address take the same place.
///
/// A file that no pair reaches, as a folded component or a renderer seed can load, needs any
/// counterpart with equal files. It gives no change of its own.
pub(crate) fn pairs(
    closures: [&Closure; 2],
    memo: &dyn ResourceMemo,
    aliases: BTreeMap<String, String>,
    addresses: BTreeMap<String, String>,
    paths: &BTreeMap<String, String>,
) -> Result<ResourcePairs> {
    let walk = Walk {
        references: closures.map(references),
        memo,
        addresses: &addresses,
    };
    let files = closures.map(files);
    let mut after: BTreeMap<_, Vec<_>> = BTreeMap::new();
    for right in roots(closures[1], &files[1]) {
        after
            .entry((right.path.as_str(), component(right)))
            .or_default()
            .push(right);
    }
    let mut pending = Vec::new();
    for left in roots(closures[0], &files[0]) {
        let owner = component(left).map(|owner| mapped(owner, paths));
        let Some(found) = after.get(&(walk.counterpart(&left.path), owner.as_deref())) else {
            continue;
        };
        let right = found
            .iter()
            .find(|right| right.instance_key == left.instance_key)
            .unwrap_or(&found[0]);
        pending.push(place(left, right));
    }
    let walked = walk.compare(pending)?;
    let equal = walked.equal && walk.covers(&walked.visited, &files)?;
    Ok(ResourcePairs {
        aliases,
        addresses,
        equal,
        changes: walked.changes,
    })
}

struct Walked {
    equal: bool,
    changes: BTreeSet<Place>,
    visited: BTreeSet<Place>,
}

struct Walk<'a> {
    references: [References<'a>; 2],
    memo: &'a dyn ResourceMemo,
    addresses: &'a BTreeMap<String, String>,
}

impl Walk<'_> {
    fn counterpart<'b>(&'b self, before: &'b str) -> &'b str {
        self.addresses.get(before).map_or(before, String::as_str)
    }

    /// Whether each file that no visited place holds has a counterpart with equal files.
    fn covers(&self, visited: &BTreeSet<Place>, files: &[BTreeSet<&str>; 2]) -> Result<bool> {
        let mut missed = files.clone();
        for place in visited {
            missed[0].remove(place.before.as_str());
            missed[1].remove(place.after.as_str());
        }
        if missed.iter().all(BTreeSet::is_empty) {
            return Ok(true);
        }
        let mut copies: BTreeMap<_, Vec<&str>> = BTreeMap::new();
        for after in &files[1] {
            if let Some(digest) = self.memo.fact(ReviewSide::After, after)?.digest {
                copies.entry(digest).or_default().push(after);
            }
        }
        for before in &files[0] {
            let digest = self.memo.fact(ReviewSide::Before, before)?.digest;
            let copies = digest.and_then(|digest| copies.get(&digest));
            let paired = files[1].get(self.counterpart(before));
            for after in paired.into_iter().chain(copies.into_iter().flatten()) {
                if (missed[0].contains(before) || missed[1].contains(after))
                    && self.compare(vec![entry_place(before, after)])?.equal
                {
                    missed[0].remove(before);
                    missed[1].remove(after);
                }
            }
        }
        Ok(missed.iter().all(BTreeSet::is_empty))
    }

    /// Follow each place. Tell whether all files are equal, and give the changes.
    fn compare(&self, mut pending: Vec<Place>) -> Result<Walked> {
        let mut walked = Walked {
            equal: true,
            changes: BTreeSet::new(),
            visited: BTreeSet::new(),
        };
        let none = BTreeMap::new();
        while let Some(place) = pending.pop() {
            if !walked.visited.insert(place.clone()) {
                continue;
            }
            let (before, after) = (place.before.as_str(), place.after.as_str());
            let paired = self.counterpart(before) == after;
            let same_addresses = equal_bytes(self.memo, before, after)?;
            let [left, right] = [
                self.references[0].get(before).unwrap_or(&none),
                self.references[1].get(after).unwrap_or(&none),
            ];
            let equal = if same_addresses {
                left.keys().eq(right.keys())
            } else {
                paired && self.memo.equal(before, after, self.addresses)?
            };
            walked.equal &= equal;
            if !same_addresses
                && !paired
                && !after.ends_with(".css")
                && self.readable(before, after)?
            {
                walked.changes.insert(place.clone());
            }
            for (url, before) in left {
                let after = if same_addresses {
                    right.get(url).copied()
                } else {
                    let after = self.counterpart(before);
                    right.values().copied().find(|path| *path == after)
                };
                if let Some(after) = after {
                    pending.push(Place {
                        before: (*before).into(),
                        after: after.into(),
                        ..place.clone()
                    });
                }
            }
        }
        Ok(walked)
    }

    fn readable(&self, before: &str, after: &str) -> Result<bool> {
        Ok(!self.memo.fact(ReviewSide::Before, before)?.unavailable
            && !self.memo.fact(ReviewSide::After, after)?.unavailable)
    }
}

/// Targets by referring file and written address.
pub(crate) type References<'a> = BTreeMap<&'a str, BTreeMap<&'a str, &'a str>>;

pub(crate) fn references(closure: &Closure) -> References<'_> {
    let mut references = References::new();
    for reference in &closure.references {
        references
            .entry(reference.source.as_str())
            .or_default()
            .insert(reference.url.as_str(), reference.path.as_str());
    }
    references
}

fn files(closure: &Closure) -> BTreeSet<&str> {
    closure
        .evidence
        .iter()
        .map(|resource| resource.path.as_str())
        .collect()
}

/// The references that no loaded file writes.
fn roots<'a>(
    closure: &'a Closure,
    files: &BTreeSet<&str>,
) -> impl Iterator<Item = &'a ResourceReach> {
    closure
        .references
        .iter()
        .filter(|reference| !files.contains(reference.source.as_str()))
}

fn component(reference: &ResourceReach) -> Option<&str> {
    match &reference.owner {
        EvidenceOwner::Entry => None,
        EvidenceOwner::Component { path } => Some(path),
    }
}

fn place(before: &ResourceReach, after: &ResourceReach) -> Place {
    Place {
        before: before.path.clone(),
        after: after.path.clone(),
        component: component(after).map(str::to_owned),
        instances: [before, after].map(|reference| reference.instance_key.clone()),
    }
}

fn entry_place(before: &str, after: &str) -> Place {
    Place {
        before: before.into(),
        after: after.into(),
        component: None,
        instances: [None, None],
    }
}

pub(crate) fn equal_bytes(memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
    let digest = memo.fact(ReviewSide::Before, before)?.digest;
    Ok(digest.is_some() && digest == memo.fact(ReviewSide::After, after)?.digest)
}
