//! Index affected consumers and group their uses in evidence order.
//! Each consumer is the entry whose views its evidence names, so a component
//! variant's own detail names the changed component and can compare.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::axes::EntryKind;
use mokly_model::projection_usage::{self, UsageConsumer, UsageOccurrence};
use mokly_model::public_detail::{RelatedComponent, UsageRow, VisualKind};
use mokly_model::review_affected::{ConsumerKind, ReviewSide};

use crate::comparison_types::ComparisonResult;
use crate::projection_context::Context;
use crate::projection_reference::References;

#[derive(Default)]
pub(crate) struct Affected {
    pub(crate) consumers: BTreeSet<String>,
    pub(crate) related: BTreeMap<String, Vec<RelatedComponent>>,
    pub(crate) rows: BTreeMap<String, Vec<UsageRow>>,
}

pub(crate) fn index(result: &ComparisonResult, context: &Context<'_>) -> Affected {
    let mut output = Affected::default();
    let references = References::new(result);
    let mut related_seen = BTreeSet::new();
    let mut uses_seen = BTreeSet::new();
    let mut uses: BTreeMap<&str, Vec<UsageOccurrence<'_>>> = BTreeMap::new();
    for effect in &result.review.affected {
        let mut projected = Vec::new();
        for evidence in &effect.evidence {
            if let Some(target) = references.affected(effect, evidence) {
                projected.push((evidence, target));
            }
        }
        for (_, target) in &projected {
            let consumer = target.metadata.path.as_str();
            output.consumers.insert(consumer.into());
            if related_seen.insert((consumer, effect.changed_component_id.as_str())) {
                output
                    .related
                    .entry(consumer.into())
                    .or_default()
                    .push(RelatedComponent {
                        path: effect.changed_component_id.clone(),
                        title: context
                            .metadata
                            .get(effect.changed_component_id.as_str())
                            .map_or(effect.changed_component_id.as_str(), |metadata| {
                                metadata.title.as_str()
                            })
                            .into(),
                    });
            }
        }
        let after: BTreeSet<_> = projected
            .iter()
            .filter(|(evidence, _)| evidence.side == ReviewSide::After)
            .map(|(evidence, target)| {
                (
                    target.metadata.path.as_str(),
                    evidence.context.viewport,
                    evidence.context.color_scheme,
                    evidence
                        .via
                        .last()
                        .map(|instance| instance.instance_key.as_str()),
                )
            })
            .collect();
        for (evidence, target) in &projected {
            if evidence.side == ReviewSide::Before
                && after.contains(&(
                    target.metadata.path.as_str(),
                    evidence.context.viewport,
                    evidence.context.color_scheme,
                    evidence
                        .via
                        .last()
                        .map(|instance| instance.instance_key.as_str()),
                ))
            {
                continue;
            }
            let Some(instance) = evidence.via.last() else {
                continue;
            };
            let (kind, entry_kind) = match effect.consumer.kind {
                ConsumerKind::Screen => (EntryKind::Screen, VisualKind::Screen),
                ConsumerKind::Component => (EntryKind::Component, VisualKind::Component),
            };
            let occurrence = UsageOccurrence {
                consumer: UsageConsumer {
                    entry_path: &target.metadata.path,
                    entry_kind,
                    title: &target.metadata.title,
                    removed: target.removed,
                    comparison_eligible: context.view_can_compare(
                        &target.metadata.path,
                        kind,
                        evidence.context.viewport,
                        evidence.context.color_scheme,
                    ),
                },
                viewport: evidence.context.viewport,
                color_scheme: evidence.context.color_scheme,
                instance_key: &instance.instance_key,
                direct: evidence.via.len() == 1,
            };
            let component = effect.changed_component_id.as_str();
            if uses_seen.insert((component, occurrence)) {
                uses.entry(component).or_default().push(occurrence);
            }
        }
    }
    output.rows = uses
        .into_iter()
        .map(|(path, occurrences)| (path.to_owned(), projection_usage::group(occurrences)))
        .collect();
    output
}
