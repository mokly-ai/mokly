//! Walk the references of both views of a move together, and compare the files at each place.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_graph::closure::Closure;
use mokly_graph::resource_reach::ResourceReach;
use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::material::mapped;
use crate::resource_memo::ResourceMemo;
use crate::resource_pairing::{self, DocumentPlace, Place, ResourcePairs, StylePlace};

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
        placed: resource_pairing::placed(&walked.visited, &aliases),
        aliases,
        addresses,
        equal,
        changes: walked.changes,
        styles: walked.styles,
    })
}

struct Walked {
    equal: bool,
    changes: BTreeSet<Place>,
    visited: BTreeSet<Place>,
    styles: BTreeMap<StylePlace, Option<BTreeMap<String, String>>>,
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
            styles: BTreeMap::new(),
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
            if !same_addresses && !paired && !stylesheet(after) && self.readable(before, after)? {
                walked.changes.insert(place.clone());
            }
            let children = if same_addresses {
                left.iter()
                    .filter_map(|(url, before)| Some((*before, *right.get(url)?)))
                    .collect()
            } else {
                self.counterparts(left, right)
            };
            for (before, after) in &children {
                pending.push(Place {
                    before: (*before).into(),
                    after: (*after).into(),
                    documents: stylesheet(after).then(|| {
                        place
                            .documents
                            .clone()
                            .unwrap_or_else(|| Arc::new(document(&place)))
                    }),
                    ..place.clone()
                });
            }
            if let Some(documents) = place.documents {
                let targets = (!same_addresses).then(|| {
                    children
                        .into_iter()
                        .map(|(before, after)| (before.into(), after.into()))
                        .collect()
                });
                let style = StylePlace {
                    before: place.before,
                    after: place.after,
                    documents,
                };
                walked.styles.insert(style, targets);
            }
        }
        Ok(walked)
    }

    /// Pair the files that two different files name. A file without a counterpart takes the file
    /// behind its own address, when that file is no counterpart of another one.
    fn counterparts<'b>(
        &self,
        left: &BTreeMap<&str, &'b str>,
        right: &BTreeMap<&str, &'b str>,
    ) -> Vec<(&'b str, &'b str)> {
        let named: BTreeSet<_> = right.values().copied().collect();
        let taken: BTreeSet<_> = left.values().map(|path| self.counterpart(path)).collect();
        left.iter()
            .filter_map(|(url, before)| {
                let after = named
                    .get(self.counterpart(before))
                    .or_else(|| right.get(url).filter(|after| !taken.contains(**after)))?;
                Some((*before, *after))
            })
            .collect()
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

fn stylesheet(path: &str) -> bool {
    path.ends_with(".css")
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
        documents: stylesheet(&after.path).then(|| Arc::new(view(before, after))),
    }
}

/// The two views as documents, by a reference that each one writes.
fn view(before: &ResourceReach, after: &ResourceReach) -> DocumentPlace {
    DocumentPlace {
        routes: [before, after].map(|reference| reference.source.clone()),
        component: None,
    }
}

fn document(place: &Place) -> DocumentPlace {
    DocumentPlace {
        routes: [place.before.clone(), place.after.clone()],
        component: place.component.clone(),
    }
}

fn entry_place(before: &str, after: &str) -> Place {
    Place {
        before: before.into(),
        after: after.into(),
        component: None,
        instances: [None, None],
        documents: None,
    }
}

pub(crate) fn equal_bytes(memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
    let digest = memo.fact(ReviewSide::Before, before)?.digest;
    Ok(digest.is_some() && digest == memo.fact(ReviewSide::After, after)?.digest)
}
