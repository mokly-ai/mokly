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
    /// Whether both views load equal files at each place.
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
/// A folded component can write a reference that has no pair. It needs any counterpart with
/// equal files, and it gives no change of its own.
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
    let [before, after] = closures.map(roots);
    let mut paired = Vec::new();
    let mut single = Vec::new();
    let mut unpaired: BTreeSet<_> = (0..after.len()).collect();
    for left in &before {
        let owner = component(left).map(|owner| mapped(owner, paths));
        let mut found = after.iter().enumerate().filter(|(_, right)| {
            right.path == walk.counterpart(&left.path) && component(right) == owner.as_deref()
        });
        let same_instance = found
            .clone()
            .find(|(_, right)| right.instance_key == left.instance_key);
        match same_instance.or_else(|| found.next()) {
            Some((index, right)) => {
                unpaired.remove(&index);
                paired.push(place(left, right));
            }
            None => single.push(after.iter().map(|right| place(left, right)).collect()),
        }
    }
    for index in unpaired {
        let places: Vec<_> = before
            .iter()
            .map(|left| place(left, after[index]))
            .collect();
        single.push(places);
    }
    let (mut equal, changes) = walk.compare(paired)?;
    for places in single {
        equal = equal && walk.any_equal(places)?;
    }
    Ok(ResourcePairs {
        aliases,
        addresses,
        equal,
        changes,
    })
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

    fn any_equal(&self, places: Vec<Place>) -> Result<bool> {
        for place in places {
            if equal_bytes(self.memo, &place.before, &place.after)? && self.compare(vec![place])?.0
            {
                return Ok(true);
            }
        }
        Ok(false)
    }

    /// Follow each place. Tell whether all files are equal, and give the changes.
    fn compare(&self, mut pending: Vec<Place>) -> Result<(bool, BTreeSet<Place>)> {
        let mut all_equal = true;
        let mut changes = BTreeSet::new();
        let mut visited = BTreeSet::new();
        while let Some(place) = pending.pop() {
            if !visited.insert(place.clone()) {
                continue;
            }
            let (before, after) = (place.before.as_str(), place.after.as_str());
            let paired = self.counterpart(before) == after;
            let same_addresses = equal_bytes(self.memo, before, after)?;
            let equal =
                same_addresses || paired && self.memo.equal(before, after, self.addresses)?;
            all_equal &= equal;
            if !equal && !paired && !after.ends_with(".css") && self.readable(before, after)? {
                changes.insert(place.clone());
            }
            let [left, right] = [
                self.references[0].get(before),
                self.references[1].get(after),
            ];
            let (Some(left), Some(right)) = (left, right) else {
                continue;
            };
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
        Ok((all_equal, changes))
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

/// The references that no loaded file writes.
fn roots(closure: &Closure) -> Vec<&ResourceReach> {
    let files: BTreeSet<_> = closure
        .evidence
        .iter()
        .map(|resource| resource.path.as_str())
        .collect();
    closure
        .references
        .iter()
        .filter(|reference| !files.contains(reference.source.as_str()))
        .collect()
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

pub(crate) fn equal_bytes(memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
    let digest = memo.fact(ReviewSide::Before, before)?.digest;
    Ok(digest.is_some() && digest == memo.fact(ReviewSide::After, after)?.digest)
}
