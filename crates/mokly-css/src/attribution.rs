//! Catalogue-wide own-page membership, nested filtering, and wire evidence.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::evidence::RuleEvidence;
use mokly_model::review_affected::ReviewSide;

use crate::attribution_membership::Boundary;
use crate::containment::ContainmentPath;
use crate::match_tree::{Containment, MatchTree};
use crate::rule_matching::{DocumentMatching, SelectorMatch};
use crate::{attribution_membership, attribution_records};

/// Path-independent before and after tuples of one changed rule.
pub type RuleIdentity = (Option<(Vec<String>, String)>, Option<(Vec<String>, String)>);

/// Catalogue-wide proof before any nested-component filtering.
pub type OwnPageMatches = BTreeMap<Arc<RuleIdentity>, BTreeSet<String>>;

/// Proof retained after the parsed document is released.
#[derive(Clone, Debug)]
pub struct MatchProof {
    /// Shared physical containment, visited innermost first.
    pub(crate) regions: ContainmentPath,
    /// Supplier ancestry used only to protect a trusted owner's supplied content.
    pub(crate) inputs: Option<ContainmentPath>,
    /// Explicit sidecar owner, independent of copies on other documents.
    pub trusted_owner: Option<String>,
}

impl MatchProof {
    /// Visit retained shared allocations for byte accounting only.
    pub fn allocations(&self, visitor: &mut dyn FnMut(usize, usize)) {
        self.regions.allocations(visitor);
        if let Some(inputs) = &self.inputs {
            inputs.allocations(visitor);
        }
    }
    /// Visit physical ancestry innermost first for every CSS delivery source.
    pub fn regions(&self) -> impl Iterator<Item = &Containment> {
        self.regions.iter()
    }
}

/// One selector outcome, detached from its document arena.
#[derive(Clone, Debug)]
pub struct SelectorProof {
    /// Original selector.
    pub selector: String,
    /// Conservative keep outcome.
    pub unresolved: bool,
    /// Proven matches across both sides.
    pub matches: Vec<MatchProof>,
}

/// One changed rule and its stylesheet, before any per-page reduction.
///
/// `observe_owned` keeps only the selectors that can give a record: an unresolved
/// selector, or a selector with a match. It keeps a rule only when the rule keeps a
/// selector. When one call has changed rules but keeps none, one marker rule stands for
/// them: the stylesheet, the identity `(None, None)`, and no selector. The marker proves
/// no match, owner, or own page. It only marks its stylesheet as examined, so the
/// reduction gives that stylesheet one `excluded` record when no other rule gives it a
/// record. A whole-sheet failure has the same identity, but it keeps one unresolved
/// selector with an empty text.
#[derive(Clone, Debug)]
pub struct RuleObservation {
    /// Delivered public stylesheet route. The rules of one observation call share one copy.
    pub stylesheet: Arc<str>,
    /// Rule identity shared across bundles and paths. A caller can give equal identities
    /// one copy.
    pub identity: Arc<RuleIdentity>,
    /// Detached selector match proof.
    pub selectors: Vec<SelectorProof>,
}

/// All rule observations of one view, page, or document.
#[derive(Clone, Debug, Default)]
pub struct PageObservation {
    /// Parent component whose own page this is, absent on screens and pages.
    pub component: Option<String>,
    /// Ordered per-stylesheet changed rule facts.
    pub rules: Vec<RuleObservation>,
}

/// Complete own-page and per-entry attribution, with no parsed document retention.
#[derive(Clone, Debug)]
pub struct Attribution {
    /// Unfiltered own-page membership used by exact owned-instance proof.
    pub own_pages: OwnPageMatches,
    /// Wire evidence corresponding to each input page.
    pub pages: Vec<Vec<RuleEvidence>>,
    /// Component impact from unowned own-root matches; trusted owners need equal inputs.
    pub changed_components: BTreeSet<String>,
    /// Page indices with a kept own-root match, used for variant reasons.
    pub component_pages: BTreeSet<usize>,
    /// Sources with kept own-root matches, separate from nested-instance records.
    pub own_page_sources: BTreeMap<usize, BTreeSet<String>>,
}

/// Retain only containment proof before releasing each view's parsed trees.
pub fn observe(
    stylesheet: &str,
    matching: &DocumentMatching,
    before: Option<&MatchTree>,
    after: Option<&MatchTree>,
) -> Vec<RuleObservation> {
    observe_owned(stylesheet, matching, before, after, None)
}

/// Retain physical proof and the supplier chain needed by declared style owners.
/// Only the selectors and rules that can give a record stay, as `RuleObservation` states.
/// A kept selector keeps one match proof for each distinct chain, as `proof` states.
pub fn observe_owned(
    stylesheet: &str,
    matching: &DocumentMatching,
    before: Option<&MatchTree>,
    after: Option<&MatchTree>,
    owner: Option<&str>,
) -> Vec<RuleObservation> {
    let route: Arc<str> = stylesheet.into();
    let rules = match matching {
        DocumentMatching::Unresolved(_) => {
            return vec![RuleObservation {
                stylesheet: route,
                identity: Arc::new((None, None)),
                selectors: vec![SelectorProof {
                    selector: String::new(),
                    unresolved: true,
                    matches: Vec::new(),
                }],
            }];
        }
        DocumentMatching::Resolved(rules) => rules,
    };
    let mut kept: Vec<_> = rules
        .iter()
        .filter_map(|rule| {
            let selectors: Vec<_> = rule
                .selectors
                .iter()
                .filter_map(|selector| proof(selector, [before, after], owner))
                .collect();
            if selectors.is_empty() {
                return None;
            }
            let (left, right) = rule.change.identity();
            Some(RuleObservation {
                stylesheet: Arc::clone(&route),
                identity: Arc::new((
                    left.map(|(selectors, declarations)| (selectors.to_vec(), declarations.into())),
                    right
                        .map(|(selectors, declarations)| (selectors.to_vec(), declarations.into())),
                )),
                selectors,
            })
        })
        .collect();
    if kept.is_empty() && !rules.is_empty() {
        kept.push(RuleObservation {
            stylesheet: route,
            identity: Arc::new((None, None)),
            selectors: Vec::new(),
        });
    }
    kept
}

/// Detach the matches of one selector. A resolved selector with no match gives no record,
/// so it gives no proof.
///
/// Only the first match of each chain stays, in match order. The chain is the identity of
/// the element's region link and, in an owned call, of its input link. The match tree
/// builder gives the elements of one component region one region link. Matches with one
/// chain give equal proofs. Each reader combines the answers of the proofs with `any` or a
/// set, so a later equal proof changes no answer. Every proof of one call has the owner of
/// the call, so the owner is no part of the chain.
fn proof(
    selector: &SelectorMatch,
    [before, after]: [Option<&MatchTree>; 2],
    owner: Option<&str>,
) -> Option<SelectorProof> {
    let mut chains = BTreeSet::new();
    let matches: Vec<_> = selector
        .elements
        .iter()
        .filter_map(|matched| {
            let tree = match matched.side {
                ReviewSide::Before => before,
                ReviewSide::After => after,
            }?;
            let element = tree.elements.get(matched.element)?;
            let inputs = owner.map(|_| &element.input_regions);
            let chain = (
                element.regions.identity(),
                inputs.map(ContainmentPath::identity),
            );
            chains.insert(chain).then(|| MatchProof {
                regions: element.regions.clone(),
                inputs: inputs.cloned(),
                trusted_owner: owner.map(str::to_owned),
            })
        })
        .collect();
    (selector.unresolved || !matches.is_empty()).then(|| SelectorProof {
        selector: selector.selector.clone(),
        unresolved: selector.unresolved,
        matches,
    })
}

/// Read normalized shared observations before attributing any entry's records.
pub fn attribute<'a>(pages: impl IntoIterator<Item = &'a PageObservation>) -> Attribution {
    let pages: Vec<_> = pages.into_iter().collect();
    let mut unfiltered = OwnPageMatches::new();
    for page in &pages {
        let Some(component) = &page.component else {
            continue;
        };
        for rule in &page.rules {
            if rule
                .selectors
                .iter()
                .filter(|selector| !selector.unresolved)
                .flat_map(|selector| &selector.matches)
                .any(|matched| attribution_membership::own_root(matched, component))
            {
                unfiltered
                    .entry(rule.identity.clone())
                    .or_default()
                    .insert(component.clone());
            }
        }
    }
    let mut changed = OwnPageMatches::new();
    let mut changed_components = BTreeSet::new();
    let mut own_page_sources = BTreeMap::<usize, BTreeSet<String>>::new();
    for (index, page) in pages.iter().enumerate() {
        let Some(component) = &page.component else {
            continue;
        };
        for rule in &page.rules {
            let unfiltered = unfiltered.get(&rule.identity);
            let kept = rule
                .selectors
                .iter()
                .filter(|selector| !selector.unresolved)
                .flat_map(|selector| &selector.matches)
                .any(|matched| {
                    attribution_membership::own_root(matched, component)
                        && attribution_membership::kept(
                            matched,
                            component,
                            unfiltered,
                            Boundary::OwnPage,
                        )
                });
            if kept {
                if rule
                    .selectors
                    .iter()
                    .filter(|selector| !selector.unresolved)
                    .flat_map(|selector| &selector.matches)
                    .any(|matched| {
                        matched.trusted_owner.is_none()
                            && attribution_membership::own_root(matched, component)
                            && attribution_membership::kept(
                                matched,
                                component,
                                unfiltered,
                                Boundary::OwnPage,
                            )
                    })
                {
                    changed_components.insert(component.clone());
                }
                changed
                    .entry(rule.identity.clone())
                    .or_default()
                    .insert(component.clone());
                own_page_sources
                    .entry(index)
                    .or_default()
                    .insert(str::to_owned(&rule.stylesheet));
            }
        }
    }
    let output = attribution_records::reduce(&pages, &changed, &unfiltered);
    Attribution {
        own_pages: unfiltered,
        pages: output,
        changed_components,
        component_pages: own_page_sources.keys().copied().collect(),
        own_page_sources,
    }
}
