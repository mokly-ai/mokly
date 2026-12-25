//! Find the counterparts of the files that only one view of a move reaches.
//!
//! Two frames or stylesheets with equal bytes write the same addresses. So the references of
//! both views tell which files must be equal, and an unrelated equal file proves nothing.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;

use mokly_graph::closure::Closure;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;
use crate::resource_pairs::{ResourcePairs, equal_bytes, evidence_paths};

/// The file kinds whose only removed and only added file pair with no other proof.
const KINDS: [&str; 14] = [
    "css", "png", "svg", "jpg", "jpeg", "webp", "avif", "gif", "woff", "woff2", "ttf", "otf",
    "html", "pdf",
];

const SIDES: [ReviewSide; 2] = [ReviewSide::Before, ReviewSide::After];

/// Pair the files of a moved view, and tell whether each file that only one view reaches has
/// a counterpart. Without one, nothing proves that both views load equal files.
///
/// The one alias of a file comes from a unique equal digest, or from an address that two
/// paired files write for equal files, or it is the only file of its kind that is left. Files
/// that only speculative hints name get an alias from the digest too, because the views compare
/// their addresses. They are no evidence, so they need no counterpart.
pub(crate) fn pair(
    closures: [&Closure; 2],
    memo: &dyn ResourceMemo,
) -> Result<(ResourcePairs, bool)> {
    let paths = closures.map(evidence_paths);
    let references = closures.map(references);
    let mut pairing = Pairing {
        memo,
        references: &references,
        unaliased: only_one_side(&paths),
        followed: BTreeSet::new(),
        result: ResourcePairs::default(),
    };
    pairing.alias_equal_files()?;
    pairing.alias_only_files()?;
    let complete = pairing.copies(&paths)?;
    let hints = closures.map(|closure| closure.hints.iter().map(String::as_str).collect());
    let [before, after] = &paths;
    pairing.unaliased = only_one_side(&hints).map(|hints| &(&hints - before) - after);
    pairing.alias_equal_files()?;
    Ok((pairing.result, complete))
}

/// Targets by referring file and written address.
type References<'a> = BTreeMap<&'a str, BTreeMap<&'a str, &'a str>>;

fn references(closure: &Closure) -> References<'_> {
    let mut references = References::new();
    for reference in &closure.references {
        references
            .entry(reference.source.as_str())
            .or_default()
            .insert(reference.url.as_str(), reference.path.as_str());
    }
    references
}

fn only_one_side<'a>([before, after]: &[BTreeSet<&'a str>; 2]) -> [BTreeSet<&'a str>; 2] {
    [before - after, after - before]
}

struct Pairing<'a> {
    memo: &'a dyn ResourceMemo,
    references: &'a [References<'a>; 2],
    /// Files that only one side reaches and that have no alias.
    unaliased: [BTreeSet<&'a str>; 2],
    /// Base and current files whose addresses are paired.
    followed: BTreeSet<(&'a str, &'a str)>,
    result: ResourcePairs,
}

impl<'a> Pairing<'a> {
    /// Alias each pair with a digest that no other file of its side has.
    fn alias_equal_files(&mut self) -> Result<()> {
        if self.unaliased.iter().any(BTreeSet::is_empty) {
            return Ok(());
        }
        let mut digests = [BTreeMap::new(), BTreeMap::new()];
        for ((paths, side), digests) in self.unaliased.iter().zip(SIDES).zip(&mut digests) {
            for path in paths {
                if let Some(digest) = self.memo.fact(side, path)?.digest {
                    digests.entry(digest).or_insert_with(Vec::new).push(*path);
                }
            }
        }
        let [before, after] = digests;
        let unique = before
            .iter()
            .filter_map(|(digest, before)| {
                match (before.as_slice(), after.get(digest)?.as_slice()) {
                    ([before], [after]) => Some((*before, *after)),
                    _ => None,
                }
            })
            .collect();
        self.accept(unique)
    }

    /// Alias the only file of each kind that is left.
    fn alias_only_files(&mut self) -> Result<()> {
        for kind in KINDS {
            let suffix = format!(".{kind}");
            let [before, after] = self.unaliased.each_ref().map(|paths| {
                let mut paths = paths.iter().filter(|path| path.ends_with(&suffix));
                paths.next().filter(|_| paths.next().is_none()).copied()
            });
            self.accept(before.zip(after).into_iter().collect())?;
        }
        Ok(())
    }

    /// Alias each pair, then pair the files that both of its files name by one address.
    fn accept(&mut self, mut pairs: Vec<(&'a str, &'a str)>) -> Result<()> {
        for (before, after) in &pairs {
            self.alias(before, after);
        }
        while let Some((before, after)) = pairs.pop() {
            if self.followed.insert((before, after)) {
                pairs.extend(self.follow(before, after)?);
            }
        }
        Ok(())
    }

    fn follow(&mut self, before: &'a str, after: &'a str) -> Result<Vec<(&'a str, &'a str)>> {
        let mut pairs = Vec::new();
        let [left, right] = self.references;
        let (Some(left), Some(right)) = (left.get(before), right.get(after)) else {
            return Ok(pairs);
        };
        let same_addresses = equal_bytes(self.memo, before, after)?;
        for (url, target) in left {
            let Some(other) = right.get(url).filter(|other| *other != target) else {
                continue;
            };
            let digest = self.memo.fact(ReviewSide::Before, target)?.digest;
            let other_digest = self.memo.fact(ReviewSide::After, other)?.digest;
            if digest.is_none() || other_digest.is_none() {
                continue;
            }
            if same_addresses {
                self.result
                    .named
                    .entry(((*other).into(), (*target).into()))
                    .or_default()
                    .insert((after.into(), before.into()));
            }
            if digest == other_digest
                && self.unaliased[0].contains(target)
                && self.unaliased[1].contains(other)
            {
                self.alias(target, other);
            }
            pairs.push((*target, *other));
        }
        Ok(pairs)
    }

    fn alias(&mut self, before: &str, after: &str) {
        self.unaliased[0].remove(before);
        self.unaliased[1].remove(after);
        self.result.aliases.insert(before.into(), after.into());
    }

    /// Pair each file left with a file of the other view that has equal bytes. False when one
    /// has none.
    fn copies(&mut self, paths: &[BTreeSet<&'a str>; 2]) -> Result<bool> {
        let mut complete = true;
        for (index, files) in mem::take(&mut self.unaliased).into_iter().enumerate() {
            if files.is_empty() {
                continue;
            }
            let [side, other] = [SIDES[index], SIDES[1 - index]];
            let mut counterparts = BTreeMap::new();
            for path in &paths[1 - index] {
                if let Some(digest) = self.memo.fact(other, path)?.digest {
                    counterparts.entry(digest).or_insert(*path);
                }
            }
            for path in files {
                let digest = self.memo.fact(side, path)?.digest;
                let Some(copy) = digest.and_then(|digest| counterparts.get(&digest)) else {
                    complete = false;
                    continue;
                };
                self.result.copies.insert(match side {
                    ReviewSide::Before => ((*copy).into(), path.into()),
                    ReviewSide::After => (path.into(), (*copy).into()),
                });
            }
        }
        Ok(complete)
    }
}
