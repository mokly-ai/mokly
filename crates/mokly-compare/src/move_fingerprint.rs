//! Candidate resource digests are prefilters; paired reads still prove relocation equality.

use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_graph::types::RenderGeneration;
use mokly_model::review_affected::ReviewSide;

use crate::comparison_error::CompareResult;
use crate::error::Result;
use crate::resource_memo::ResourceMemo;

/// Digest the resources that count while the regions of `ignored` hide their content, then
/// the resources that count when every region is ordinary content.
pub(crate) fn resources(
    generation: &dyn RenderGeneration,
    memo: &dyn ResourceMemo,
    side: ReviewSide,
    route: &str,
    ignored: &BTreeSet<String>,
) -> Result<[BTreeMap<String, String>; 2]> {
    let closure = generation.closure(route).compare()?;
    let ordinary = digests(memo, side, &closure)?;
    let counted = if ignored.is_empty() {
        ordinary.clone()
    } else {
        digests(memo, side, &closure.without_ignored(ignored))?
    };
    Ok([counted, ordinary])
}

fn digests(
    memo: &dyn ResourceMemo,
    side: ReviewSide,
    closure: &Closure,
) -> Result<BTreeMap<String, String>> {
    let mut hashes = BTreeMap::new();
    let mut stylesheets = BTreeSet::new();
    for resource in &closure.evidence {
        if let Some(hash) = memo.fact(side, &resource.path)?.digest {
            hashes.insert(resource.path.clone(), format!("resource:{hash}"));
            if resource.path.ends_with(".css") {
                stylesheets.insert(resource.path.clone());
            }
        }
    }
    for path in &closure.hints {
        if let Some(hash) = memo.fact(side, path)?.digest {
            hashes.insert(path.clone(), format!("resource:{hash}"));
        }
    }
    for path in stylesheets {
        if let Some(hash) = memo.fingerprint(side, &path, &hashes)? {
            hashes.insert(path, format!("resource:{hash}"));
        }
    }
    Ok(hashes)
}
