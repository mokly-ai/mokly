//! Find the one current file that replaces each base file of a moved view.

use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;
use crate::resource_pairs::{addresses, equal_bytes};

/// The file kinds whose only removed and only added file pair with no other proof.
const KINDS: [&str; 14] = [
    "css", "png", "svg", "jpg", "jpeg", "webp", "avif", "gif", "woff", "woff2", "ttf", "otf",
    "html", "pdf",
];

/// Pair the files that only one view names. A pair has a unique equal digest, or it holds the
/// only file of its kind that is left on each side. Then the addresses that two paired files
/// write pair the equal files that are left. The result holds only references of the paired
/// view, so the address rewrite of HTML and CSS stays in that view. A file that a hint of the
/// other view names keeps its address there.
pub(crate) fn aliases(
    closures: [&Closure; 2],
    memo: &dyn ResourceMemo,
) -> Result<BTreeMap<String, String>> {
    let [before, after] = closures.map(named);
    let mut left: BTreeSet<_> = &before - &after;
    let mut right: BTreeSet<_> = &after - &before;
    let mut result = BTreeMap::new();
    if left.is_empty() || right.is_empty() {
        return Ok(result);
    }
    let mut pairs = equal_files(&left, &right, memo)?;
    for (before, after) in &pairs {
        left.remove(before);
        right.remove(after);
    }
    for kind in KINDS {
        let suffix = format!(".{kind}");
        if let (Some(before), Some(after)) = (only(&left, &suffix), only(&right, &suffix)) {
            pairs.push((before, after));
        }
    }
    for (before, after) in &pairs {
        result.insert((*before).to_owned(), (*after).to_owned());
    }
    left.retain(|path| !loads(closures[1], path));
    let mut followed = BTreeSet::new();
    while let Some((before, after)) = pairs.pop() {
        if !followed.insert((before, after)) {
            continue;
        }
        let [from, to] = [(closures[0], before), (closures[1], after)]
            .map(|(closure, source)| addresses(&closure.references, source));
        for (url, before) in from {
            let Some(after) = to.get(url).copied().filter(|after| *after != before) else {
                continue;
            };
            if left.contains(before) && equal_bytes(memo, before, after)? {
                result.entry(before.into()).or_insert_with(|| after.into());
            }
            pairs.push((before, after));
        }
    }
    Ok(result)
}

fn only<'a>(paths: &BTreeSet<&'a str>, suffix: &str) -> Option<&'a str> {
    let mut paths = paths.iter().filter(|path| path.ends_with(suffix));
    paths.next().filter(|_| paths.next().is_none()).copied()
}

/// The files that a view loads, and those that a hint inside a loaded file names.
fn named(closure: &Closure) -> BTreeSet<&str> {
    closure
        .evidence
        .iter()
        .chain(&closure.hints)
        .map(|resource| resource.path.as_str())
        .collect()
}

/// Whether any reference of a view names a file, a hint of the view itself included.
fn loads(closure: &Closure, path: &str) -> bool {
    path.strip_prefix("static/")
        .is_some_and(|path| closure.files.contains(path))
}

fn equal_files<'a>(
    left: &BTreeSet<&'a str>,
    right: &BTreeSet<&'a str>,
    memo: &dyn ResourceMemo,
) -> Result<Vec<(&'a str, &'a str)>> {
    let digests = |side, paths: &BTreeSet<&'a str>| -> Result<_> {
        let mut digests = BTreeMap::<_, Vec<_>>::new();
        for path in paths {
            if let Some(digest) = memo.fact(side, path)?.digest {
                digests.entry(digest).or_default().push(*path);
            }
        }
        Ok(digests)
    };
    let before = digests(ReviewSide::Before, left)?;
    let after = digests(ReviewSide::After, right)?;
    Ok(before
        .iter()
        .filter_map(
            |(digest, before)| match (before.as_slice(), after.get(digest)?.as_slice()) {
                ([before], [after]) => Some((*before, *after)),
                _ => None,
            },
        )
        .collect())
}
