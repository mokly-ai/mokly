//! Index affected consumers and accumulate their rows in evidence order.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::axes::EntryKind;
use mokly_model::projection_usage::{UsageAccumulator, UsageConsumer, UsageOccurrence};
use mokly_model::public_detail::{RelatedComponent, UsageRow, VisualKind};
use mokly_model::review::ReviewState;
use mokly_model::review_affected::{ConsumerKind, ReviewSide};

use crate::comparison_types::{ComparisonResult, ViewKey};
use crate::material::mapped;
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
    let own_uses = own_uses(result);
    let mut related_seen = BTreeSet::new();
    let mut rows_by_component = BTreeMap::<&str, UsageAccumulator<'_>>::new();
    for effect in &result.review.affected {
        let (kind, entry_kind) = match effect.consumer.kind {
            ConsumerKind::Screen => (EntryKind::Screen, VisualKind::Screen),
            ConsumerKind::Component => (EntryKind::Component, VisualKind::Component),
        };
        let mut projected = Vec::new();
        for evidence in &effect.evidence {
            let Some(target) = references.affected(effect, evidence) else {
                continue;
            };
            let consumer = target.metadata.path.as_str();
            let comparison_eligible = context.can_compare(consumer, kind)
                && context
                    .shown_view(
                        consumer,
                        evidence.context.viewport,
                        evidence.context.color_scheme,
                    )
                    .is_none_or(|view| match view.state {
                        ReviewState::Added => false,
                        ReviewState::Changed => true,
                        ReviewState::Removed => kind == EntryKind::Component,
                        ReviewState::Unchanged | ReviewState::IgnoredOnly => own_uses.contains(&(
                            effect.changed_component_id.as_str(),
                            effect.consumer.kind,
                            consumer.to_ascii_lowercase(),
                            view.key,
                        )),
                    });
            if comparison_eligible {
                output.consumers.insert(consumer.into());
            }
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
            projected.push((evidence, target, comparison_eligible));
        }
        let after: BTreeSet<_> = projected
            .iter()
            .filter(|(evidence, _, _)| evidence.side == ReviewSide::After)
            .map(|(evidence, target, _)| {
                (
                    target.metadata.path.as_str(),
                    evidence.context.viewport,
                    evidence.context.color_scheme,
                    evidence.via.last().map(|instance| &*instance.instance_key),
                )
            })
            .collect();
        for (evidence, target, comparison_eligible) in &projected {
            if evidence.side == ReviewSide::Before
                && after.contains(&(
                    target.metadata.path.as_str(),
                    evidence.context.viewport,
                    evidence.context.color_scheme,
                    evidence.via.last().map(|instance| &*instance.instance_key),
                ))
            {
                continue;
            }
            let Some(instance) = evidence.via.last() else {
                continue;
            };
            let occurrence = UsageOccurrence {
                consumer: UsageConsumer {
                    entry_path: &target.metadata.path,
                    entry_kind,
                    title: &target.metadata.title,
                    removed: target.removed,
                    comparison_eligible: *comparison_eligible,
                },
                viewport: evidence.context.viewport,
                color_scheme: evidence.context.color_scheme,
                instance_key: &instance.instance_key,
                direct: evidence.via.len() == 1,
            };
            rows_by_component
                .entry(effect.changed_component_id.as_str())
                .or_default()
                .add(occurrence);
        }
    }
    output.rows = rows_by_component
        .into_iter()
        .map(|(path, rows)| (path.to_owned(), rows.into_rows()))
        .collect();
    output
}

type OwnUse<'a> = (&'a str, ConsumerKind, String, ViewKey);

/// Index each changed component's uses by the entry that rendered the view.
/// Accepted pairs carry base evidence to its current owner, including transfers.
fn own_uses(result: &ComparisonResult) -> BTreeSet<OwnUse<'_>> {
    let paths = result.pairing.paths(
        &result.before.catalogue().model,
        &result.after.catalogue().model,
    );
    let mut uses = BTreeSet::new();
    for effect in &result.review.affected {
        for evidence in &effect.evidence {
            let view = &evidence.context;
            let mut path = match evidence.side {
                ReviewSide::Before => mapped(&view.entry.path, &paths),
                ReviewSide::After => view.entry.path.clone(),
            };
            path.make_ascii_lowercase();
            uses.insert((
                effect.changed_component_id.as_str(),
                view.kind,
                path,
                ViewKey {
                    viewport: Some(view.viewport),
                    color_scheme: view.color_scheme,
                },
            ));
        }
    }
    uses
}
