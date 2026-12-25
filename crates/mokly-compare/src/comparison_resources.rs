//! Validate both resource closures, prove relocation aliases, and collect rule evidence.

use mokly_css::attribution::{PageObservation, observe};
use mokly_css::rules;
use mokly_graph::closure::Closure;
use mokly_graph::comparison_input::RetainedComparisonInput;
use mokly_graph::types::RenderGeneration;
use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::review_affected::ReviewSide;
use std::collections::{BTreeMap, BTreeSet};

use crate::comparison_error::CompareResult;
use crate::comparison_read_limit::{self, SideReadLimit};
use crate::css_documents::matching::DocumentCss;
use crate::error::Result;
use crate::material::mapped;
use crate::material_urls;
use crate::resource_memo::ResourceMemo;

/// Per-pair closure evidence that counts, outside the ignore regions of both sides.
pub(crate) struct Resources {
    pub(crate) before: Closure,
    pub(crate) after: Closure,
    pub(crate) aliases: BTreeMap<String, String>,
}

impl Resources {
    /// Join the closures of both sides. `ignored` holds the ignore regions that hide their
    /// content, so the files of a region that one side lacks keep their evidence.
    pub(crate) fn join(closures: [Closure; 2], ignored: &BTreeSet<String>) -> Self {
        let [before, after] = closures.map(|closure| closure.without_ignored(ignored));
        Self {
            before,
            after,
            aliases: BTreeMap::new(),
        }
    }
}

/// Read the base and head closures in order without computing memo-dependent aliases.
#[tracing::instrument(name = "review.resource-graph", skip_all, err)]
pub(crate) fn closures(
    before: &dyn RenderGeneration,
    after: &dyn RenderGeneration,
    before_route: Option<&str>,
    after_route: Option<&str>,
    retained: Option<RetainedComparisonInput>,
    reads: Option<&SideReadLimit>,
) -> Result<[Closure; 2]> {
    let left = match retained {
        Some(RetainedComparisonInput::Ready(input)) => input.closure,
        Some(RetainedComparisonInput::Deferred(recipe)) => recipe.closure(),
        None => before_route.map_or_else(
            || Ok(Closure::default()),
            |route| {
                comparison_read_limit::read(reads, ReviewSide::Before, || before.closure(route))
                    .compare()
            },
        )?,
    };
    let right = after_route.map_or_else(
        || Ok(Closure::default()),
        |route| {
            comparison_read_limit::read(reads, ReviewSide::After, || after.closure(route)).compare()
        },
    )?;
    Ok([left, right])
}

/// Pairs a moved view's base-only resources with its head-only resources: by a
/// unique equal digest on both sides, or as the sole removed and added resource
/// of one file kind. The map holds only this view's closure references, so the
/// alias rewrite of HTML and CSS stays scoped to the paired view.
pub(crate) fn aliases(
    before: &Closure,
    after: &Closure,
    memo: &dyn ResourceMemo,
) -> Result<BTreeMap<String, String>> {
    let before: BTreeSet<_> = before
        .evidence
        .iter()
        .map(|resource| resource.path.as_str())
        .collect();
    let after: BTreeSet<_> = after
        .evidence
        .iter()
        .map(|resource| resource.path.as_str())
        .collect();
    let mut left_hashes: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut right_hashes: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut result = BTreeMap::new();
    for path in before.difference(&after) {
        if let Some(hash) = memo.fact(ReviewSide::Before, path)?.digest {
            left_hashes.entry(hash).or_default().push((*path).into());
        }
    }
    for path in after.difference(&before) {
        if let Some(hash) = memo.fact(ReviewSide::After, path)?.digest {
            right_hashes.entry(hash).or_default().push((*path).into());
        }
    }
    for (hash, left) in &left_hashes {
        if left.len() == 1
            && let Some(right) = right_hashes.get(hash).filter(|paths| paths.len() == 1)
        {
            result.insert(left[0].clone(), right[0].clone());
        }
    }
    for extension in [
        "css", "png", "svg", "jpg", "jpeg", "webp", "avif", "gif", "woff", "woff2", "ttf", "otf",
        "html", "pdf",
    ] {
        let left: Vec<_> = before
            .difference(&after)
            .filter(|path| path.ends_with(&format!(".{extension}")) && !result.contains_key(**path))
            .collect();
        let right: Vec<_> = after
            .difference(&before)
            .filter(|path| {
                path.ends_with(&format!(".{extension}"))
                    && !result.values().any(|value| value == **path)
            })
            .collect();
        if left.len() == 1 && right.len() == 1 {
            result.insert((**left[0]).into(), (**right[0]).into());
        }
    }
    Ok(result)
}

pub(crate) struct ResourceInput<'a> {
    pub(crate) resources: &'a Resources,
    pub(crate) paths: &'a BTreeMap<String, String>,
}

#[tracing::instrument(name = "review.css-analysis", skip_all, err)]
pub(crate) fn evidence(
    input: ResourceInput<'_>,
    css: &mut DocumentCss<'_>,
    observation: &mut PageObservation,
) -> Result<Vec<ResourceEvidence>> {
    let resources = input.resources;
    let mut candidates: BTreeSet<_> = resources
        .before
        .evidence
        .iter()
        .map(|resource| {
            resources
                .aliases
                .get(&resource.path)
                .unwrap_or(&resource.path)
                .clone()
        })
        .collect();
    candidates.extend(
        resources
            .after
            .evidence
            .iter()
            .map(|resource| resource.path.clone()),
    );
    let inverse: BTreeMap<_, _> = resources
        .aliases
        .iter()
        .map(|(before, after)| (after, before))
        .collect();
    let mut output = Vec::new();
    for path in candidates {
        let before_path = inverse.get(&path).copied().unwrap_or(&path);
        if css.memo.equal(before_path, &path, &resources.aliases)? {
            continue;
        }
        if path.ends_with(".css") {
            let diff = css.memo.diff(before_path, &path, &resources.aliases)?;
            if matches!(diff.as_ref(), rules::RuleDiff::Resolved { added, removed, changed } if added.is_empty() && removed.is_empty() && changed.is_empty())
            {
                continue;
            }
            for context in css.contexts(&path) {
                let matches = css.matching(&context, &diff);
                let [left, right] = css.trees(&context);
                observation
                    .rules
                    .extend(observe(&path, &matches, left, right));
            }
        } else {
            for (side, paths) in [
                (&resources.before.evidence, input.paths),
                (&resources.after.evidence, &BTreeMap::new()),
            ] {
                for reference in side.iter().filter(|reference| {
                    resources
                        .aliases
                        .get(&reference.path)
                        .unwrap_or(&reference.path)
                        == &path
                }) {
                    let owner = match &reference.owner {
                        EvidenceOwner::Entry => EvidenceOwner::Entry,
                        EvidenceOwner::Component { path } => EvidenceOwner::Component {
                            path: mapped(path, paths),
                        },
                    };
                    output.push(ResourceEvidence {
                        path: path.clone(),
                        owner,
                    });
                }
            }
        }
    }
    output.sort_by(|left, right| {
        mokly_model::review_order::resource_key(left)
            .cmp(&mokly_model::review_order::resource_key(right))
    });
    output.dedup();
    Ok(output)
}

pub(crate) fn css_urls(bytes: &[u8], source: &str, aliases: &BTreeMap<String, String>) -> Vec<u8> {
    let Ok(text) = str::from_utf8(bytes) else {
        return bytes.to_vec();
    };
    material_urls::css(text, source, aliases).into_bytes()
}
