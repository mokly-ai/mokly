//! Validate both resource closures, prove relocation aliases, and collect rule evidence.

use mokly_css::attribution::{PageObservation, observe};
use mokly_css::rules::RuleDiff;
use mokly_graph::closure::Closure;
use mokly_graph::comparison_input::RetainedComparisonInput;
use mokly_graph::types::RenderGeneration;
use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::review_affected::ReviewSide;
use std::collections::{BTreeMap, BTreeSet};

use crate::comparison_error::CompareResult;
use crate::comparison_read_limit::{self, SideReadLimit};
use crate::css_documents::matching::{DocumentCss, DocumentPair, LoadedSheet};
use crate::error::Result;
use crate::material::mapped;
use crate::resource_memo::ResourceMemo;
use crate::resource_pairing::ResourcePairs;
use crate::{material_urls, resource_pairing, resource_walk};

/// Per-pair closure evidence that counts, outside the ignore regions of both sides.
pub(crate) struct Resources {
    pub(crate) before: Closure,
    pub(crate) after: Closure,
    pub(crate) pairs: ResourcePairs,
}

impl Resources {
    /// Join the closures of both sides. `ignored` holds the ignore regions that hide their
    /// content, so the files of a region that one side lacks keep their evidence.
    pub(crate) fn join(closures: [Closure; 2], ignored: &BTreeSet<String>) -> Self {
        let [before, after] = closures.map(|closure| closure.without_ignored(ignored));
        Self {
            before,
            after,
            pairs: ResourcePairs::default(),
        }
    }

    /// Pair the files of a moved view. `paths` maps each base component path of an accepted
    /// move.
    pub(crate) fn pair(
        &mut self,
        memo: &dyn ResourceMemo,
        paths: &BTreeMap<String, String>,
    ) -> Result<()> {
        let closures = [&self.before, &self.after];
        let aliases = resource_pairing::aliases(closures, memo)?;
        let addresses = resource_pairing::addresses(closures, memo, &aliases)?;
        self.pairs = resource_walk::pairs(closures, memo, aliases, addresses, paths)?;
        Ok(())
    }

    /// Whether both views load equal files at each place, and the bytes of every file are known.
    pub(crate) fn prove_equal(&self, memo: &dyn ResourceMemo) -> Result<bool> {
        if !self.pairs.equal {
            return Ok(false);
        }
        for (side, closure) in [
            (ReviewSide::Before, &self.before),
            (ReviewSide::After, &self.after),
        ] {
            for resource in &closure.evidence {
                if memo.fact(side, &resource.path)?.unavailable {
                    return Ok(false);
                }
            }
        }
        Ok(true)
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
    if resources.pairs.equal {
        return Ok(Vec::new());
    }
    let mut candidates: BTreeSet<_> = resources
        .before
        .evidence
        .iter()
        .map(|resource| {
            resources
                .pairs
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
        .pairs
        .aliases
        .iter()
        .map(|(before, after)| (after, before))
        .collect();
    let placed = observe_places(&resources.pairs, css, observation)?;
    let mut output = Vec::new();
    for path in candidates {
        let before_path = inverse.get(&path).copied().unwrap_or(&path);
        if css
            .memo
            .equal(before_path, &path, &resources.pairs.aliases)?
        {
            continue;
        }
        if path.ends_with(".css") {
            let sheets = [before_path.as_str(), &path];
            let mut contexts = css.contexts(sheets);
            contexts.retain(|context| {
                !css.loaded(*context, sheets)
                    .iter()
                    .all(|loaded| placed.contains(loaded))
            });
            if contexts.is_empty() {
                continue;
            }
            let diff = css
                .memo
                .diff(before_path, &path, &resources.pairs.aliases)?;
            observe_rules(&path, contexts, &diff, css, observation);
        } else {
            for (side, evidence, paths) in [
                (ReviewSide::Before, &resources.before.evidence, input.paths),
                (
                    ReviewSide::After,
                    &resources.after.evidence,
                    &BTreeMap::new(),
                ),
            ] {
                for reference in evidence.iter().filter(|reference| {
                    resources
                        .pairs
                        .aliases
                        .get(&reference.path)
                        .unwrap_or(&reference.path)
                        == &path
                }) {
                    let component = match &reference.owner {
                        EvidenceOwner::Entry => None,
                        EvidenceOwner::Component { path } => Some(mapped(path, paths)),
                    };
                    let usage = (side, reference.path.clone(), component);
                    if !resources.pairs.placed.contains(&usage) {
                        output.push(row(&path, usage.2));
                    }
                }
            }
        }
    }
    sort(&mut output);
    Ok(output)
}

/// Observe the changed rules of each stylesheet in the documents that load it at one place. Give
/// each stylesheet that such a document loads.
fn observe_places(
    pairs: &ResourcePairs,
    css: &mut DocumentCss<'_>,
    observation: &mut PageObservation,
) -> Result<BTreeSet<LoadedSheet>> {
    let mut placed = BTreeSet::new();
    for (place, targets) in &pairs.styles {
        let sheets = [place.before.as_str(), &place.after];
        let contexts = css.placed(place);
        for context in &contexts {
            placed.extend(css.loaded(*context, sheets));
        }
        let Some(targets) = targets else {
            continue;
        };
        if !css.memo.equal(sheets[0], sheets[1], targets)? {
            let diff = css.memo.diff(sheets[0], sheets[1], targets)?;
            observe_rules(sheets[1], contexts, &diff, css, observation);
        }
    }
    Ok(placed)
}

fn observe_rules(
    path: &str,
    contexts: BTreeSet<DocumentPair>,
    diff: &RuleDiff,
    css: &mut DocumentCss<'_>,
    observation: &mut PageObservation,
) {
    if matches!(diff, RuleDiff::Resolved { added, removed, changed } if added.is_empty() && removed.is_empty() && changed.is_empty())
    {
        return;
    }
    for context in contexts {
        let matches = css.matching(context, diff);
        let [left, right] = css.trees(context);
        observation
            .rules
            .extend(observe(path, &matches, left, right));
    }
}

fn row(path: &str, component: Option<String>) -> ResourceEvidence {
    ResourceEvidence {
        path: path.into(),
        owner: component.map_or(EvidenceOwner::Entry, |path| EvidenceOwner::Component {
            path,
        }),
    }
}

/// Add the images and documents that differ at one place.
pub(crate) fn with_changes(
    mut evidence: Vec<ResourceEvidence>,
    pairs: &ResourcePairs,
) -> Vec<ResourceEvidence> {
    evidence.extend(
        pairs
            .changes
            .iter()
            .map(|place| row(&place.after, place.component.clone())),
    );
    sort(&mut evidence);
    evidence
}

fn sort(evidence: &mut Vec<ResourceEvidence>) {
    evidence.sort_by(|left, right| {
        mokly_model::review_order::resource_key(left)
            .cmp(&mokly_model::review_order::resource_key(right))
    });
    evidence.dedup();
}

pub(crate) fn css_urls(bytes: &[u8], source: &str, aliases: &BTreeMap<String, String>) -> Vec<u8> {
    let Ok(text) = str::from_utf8(bytes) else {
        return bytes.to_vec();
    };
    material_urls::css(text, source, aliases).into_bytes()
}
