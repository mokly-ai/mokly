//! Record proof inputs at the complete resource walk's read boundaries.

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use mokly_html::tree::Node;
use mokly_model::escaped_input::Escape;
use mokly_model::evidence::EvidenceOwner;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::namespace;

use crate::closure::{Closure, Walker};
use crate::closure_prefetch;
use crate::closure_seeds;
use crate::closure_target;
use crate::error::{Result, invalid};
use crate::head_validation::{ValidationRead, ValidationRecorder};
use crate::reference_index::ReferenceEdge;
use crate::references::{ResourceReference, collect_with};
use crate::resource_reach::{ReachedResource, ResourceReach};
use crate::urls::local_target;
use crate::viewer_fonts::ViewerFonts;

/// Each resource by its path, owner path, and ignore regions.
type Reached = BTreeMap<(String, String, BTreeSet<String>), EvidenceOwner>;

pub(crate) fn collect(
    walker: &Walker,
    route: &str,
    tree: &[Node],
    seeds: &[String],
    fonts: ViewerFonts,
    recorder: &dyn ValidationRecorder,
) -> Result<Closure> {
    recorder.input(ValidationRead::Policy, "");
    recorder.input(ValidationRead::Document, route);
    let mut result = Closure::default();
    let source = namespace::generated(route);
    let references = collect_with(tree, &|css| {
        fonts.followed(&source, walker.index.style_references(css))
    });
    let mut queue: VecDeque<_> = references
        .iter()
        .cloned()
        .map(|reference| (source.clone(), None, reference, false))
        .collect();
    let (seeded, warnings) = closure_seeds::queue(route, seeds);
    queue.extend(
        seeded
            .into_iter()
            .map(|(base, reference)| (base, Some(source.clone()), reference, false)),
    );
    result.warnings.extend(warnings);
    closure_prefetch::prefetch(walker, &source, &references)?;
    let mut edges: BTreeMap<String, Vec<ReferenceEdge>> = BTreeMap::new();
    let mut visited = BTreeSet::new();
    let mut evidence = BTreeMap::new();
    let mut hints = BTreeMap::new();
    while let Some((base, declared_by, reference, nested_hint)) = queue.pop_front() {
        let target = match local_target(&base, &reference.url) {
            Ok(target) => target,
            Err(source) => {
                return Err(invalid(
                    route,
                    MessageText::new()
                        .input(route)
                        .fixed(fixed!(": invalid resource URL \""))
                        .escaped_input(&reference.url, Escape::Debug)
                        .fixed(fixed!("\": "))
                        .fixed(source.reason()),
                ));
            }
        };
        let Some(target) = target else {
            continue;
        };
        if !target.starts_with(&namespace::generated(""))
            && let Some(path) = target.strip_prefix("static/")
        {
            recorder.observe(path);
            if let Some(observer) = &walker.observer {
                observer.observe(route, path);
            }
        }
        if target.starts_with(&namespace::generated("")) {
            recorder.input(ValidationRead::GeneratedMembership, &target);
        }
        if let Some(generated) = target.strip_prefix(&namespace::generated(""))
            && walker.generated.is_document(generated)
        {
            continue;
        }
        let owner_key = match &reference.owner {
            EvidenceOwner::Entry => String::new(),
            EvidenceOwner::Component { path } => path.clone(),
        };
        let named = if reference.speculative {
            nested_hint.then_some(&mut hints)
        } else {
            Some(&mut evidence)
        };
        if let Some(named) = named {
            named.insert(
                (target.clone(), owner_key.clone(), reference.ignores.clone()),
                reference.owner.clone(),
            );
        }
        if !reference.speculative {
            result.references.push(ResourceReach {
                path: target.clone(),
                owner: reference.owner.clone(),
                instance_key: reference.instance_key.clone(),
                ignores: reference.ignores.clone(),
                source: declared_by.unwrap_or(base),
                url: reference.url.clone(),
            });
        }
        if !visited.insert((
            target.clone(),
            owner_key,
            reference.instance_key.clone(),
            reference.speculative,
            nested_hint,
            reference.ignores.clone(),
        )) {
            continue;
        }
        let children = if let Some(cached) = edges.get(&target) {
            cached.clone()
        } else {
            let Some(children) = closure_target::read(
                walker,
                route,
                &target,
                &reference.url,
                recorder,
                &mut result,
            )?
            else {
                continue;
            };
            edges.insert(target.clone(), children.clone());
            children
        };
        for child in children {
            queue.push_back((
                target.clone(),
                None,
                ResourceReference {
                    url: child.url,
                    owner: reference.owner.clone(),
                    speculative: reference.speculative || child.speculative,
                    ignores: reference.ignores.clone(),
                    instance_key: reference.instance_key.clone(),
                },
                nested_hint || (child.speculative && !reference.speculative),
            ));
        }
    }
    result.edges = edges
        .into_iter()
        .map(|(path, edges)| (path, edges.into_iter().map(|edge| edge.url).collect()))
        .collect();
    let [evidence, hints] = [evidence, hints].map(|named: Reached| {
        named
            .into_iter()
            .map(|((path, _, ignores), owner)| ReachedResource {
                path,
                owner,
                ignores,
            })
            .collect()
    });
    result.evidence = evidence;
    result.hints = hints;
    Ok(result)
}
