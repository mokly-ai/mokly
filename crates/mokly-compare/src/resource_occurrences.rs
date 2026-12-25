//! Walk the references of both views of a move together, and pair the files at each place.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;

use mokly_graph::closure::Closure;
use mokly_graph::resource_reach::ResourceReach;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::material::mapped;
use crate::resource_memo::ResourceMemo;
use crate::resource_pairs::{self, Occurrence, addresses, component, equal_bytes};

/// Each place that both views load a file from, and whether the views load equal files.
pub(crate) struct Occurrences {
    pub(crate) found: BTreeSet<Occurrence>,
    pub(crate) equal: bool,
}

/// Start with the references of the two views, which correspond through `aliases`. Files with
/// equal bytes write the same addresses, so the files behind one address correspond.
pub(crate) fn collect(
    closures: [&Closure; 2],
    memo: &dyn ResourceMemo,
    aliases: &BTreeMap<String, String>,
    paths: &BTreeMap<String, String>,
) -> Result<Occurrences> {
    let mut walk = Walk {
        closures,
        memo,
        aliases,
        result: Occurrences {
            found: BTreeSet::new(),
            equal: true,
        },
    };
    let [paired, proof] = walk.roots(paths)?;
    walk.walk(paired)?;
    let found = walk.result.found.clone();
    walk.walk(proof)?;
    Ok(Occurrences {
        found,
        equal: walk.result.equal,
    })
}

struct Walk<'a> {
    closures: [&'a Closure; 2],
    memo: &'a dyn ResourceMemo,
    aliases: &'a BTreeMap<String, String>,
    result: Occurrences,
}

impl Walk<'_> {
    /// Pair each reference of one view with one reference that the same component supplies in
    /// the other view, by the address and then by equal bytes. The references that are left
    /// take any counterpart, for the proof only.
    fn roots(&mut self, paths: &BTreeMap<String, String>) -> Result<[Vec<Occurrence>; 2]> {
        let [before, after] = self.closures.map(roots);
        let [mut left, mut right] = [before.clone(), after.clone()];
        let mut paired = Vec::new();
        for same_path in [true, false] {
            for root in mem::take(&mut left) {
                let owner = component(&root.owner).map(|owner| mapped(owner, paths));
                let mut found = None;
                for (index, other) in right.iter().enumerate() {
                    if component(&other.owner) == owner.as_deref()
                        && self.corresponds(root, other, same_path)?
                    {
                        found = Some(index);
                        break;
                    }
                }
                match found {
                    Some(index) => paired.push(occurrence([root, right.remove(index)])),
                    None => left.push(root),
                }
            }
        }
        let mut proof = Vec::new();
        for pairs in left
            .iter()
            .map(|root| {
                after
                    .iter()
                    .map(|other| [*root, *other])
                    .collect::<Vec<_>>()
            })
            .chain(
                right
                    .iter()
                    .map(|root| before.iter().map(|other| [*other, *root]).collect()),
            )
        {
            let mut found = None;
            for pair in pairs {
                if self.corresponds(pair[0], pair[1], false)? {
                    found = Some(occurrence(pair));
                    break;
                }
            }
            self.result.equal &= found.is_some();
            proof.extend(found);
        }
        Ok([paired, proof])
    }

    fn corresponds(
        &self,
        left: &ResourceReach,
        right: &ResourceReach,
        same_path: bool,
    ) -> Result<bool> {
        let path = self.aliases.get(&left.path).unwrap_or(&left.path);
        Ok(path == &right.path || !same_path && equal_bytes(self.memo, &left.path, &right.path)?)
    }

    fn walk(&mut self, mut pending: Vec<Occurrence>) -> Result<()> {
        while let Some(occurrence) = pending.pop() {
            if !self.result.found.contains(&occurrence) {
                pending.extend(self.visit(occurrence)?);
            }
        }
        Ok(())
    }

    /// Compare the files of one place, and give the places that they lead to.
    fn visit(&mut self, occurrence: Occurrence) -> Result<Vec<Occurrence>> {
        let (before, after) = (&occurrence.before, &occurrence.after);
        let counterpart = self.aliases.get(before).unwrap_or(before);
        let unavailable = self.memo.fact(ReviewSide::Before, before)?.unavailable
            || self.memo.fact(ReviewSide::After, after)?.unavailable;
        if unavailable && counterpart != after {
            self.result.equal = false;
            return Ok(Vec::new());
        }
        let same_addresses = equal_bytes(self.memo, before, after)?;
        let map =
            resource_pairs::address_map(self.aliases, self.memo, self.closures, before, after)?;
        self.result.equal &=
            same_addresses || resource_pairs::equal(self.memo, before, after, &map)?;
        let [left, right] = [(self.closures[0], before), (self.closures[1], after)]
            .map(|(closure, source)| addresses(&closure.references, source));
        let loaded: BTreeSet<_> = right.values().copied().collect();
        let mut children = Vec::new();
        for (url, before) in left {
            let after = if same_addresses {
                right.get(url).copied()
            } else {
                let after = map.get(before).map_or(before, String::as_str);
                loaded.get(after).copied()
            };
            let Some(after) = after else {
                continue;
            };
            let document = if occurrence.after.ends_with(".css") {
                &occurrence.document
            } else {
                &occurrence.after
            };
            children.push(Occurrence {
                before: before.into(),
                after: after.into(),
                owners: occurrence.owners.clone(),
                document: document.clone(),
            });
        }
        self.result.found.insert(occurrence);
        Ok(children)
    }
}

fn occurrence(pair: [&ResourceReach; 2]) -> Occurrence {
    Occurrence {
        before: pair[0].path.clone(),
        after: pair[1].path.clone(),
        owners: pair.map(|root| component(&root.owner).map(str::to_owned)),
        document: pair[1].source.clone(),
    }
}

/// The references that no other file of the view writes, one for each file and owner.
fn roots(closure: &Closure) -> Vec<&ResourceReach> {
    let files = resource_pairs::evidence_paths(closure);
    let mut seen = BTreeSet::new();
    closure
        .references
        .iter()
        .filter(|reference| {
            !files.contains(reference.source.as_str())
                && seen.insert((&reference.path, component(&reference.owner)))
        })
        .collect()
}
