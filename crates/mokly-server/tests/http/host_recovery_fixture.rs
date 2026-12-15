//! The accepted comparison has a changed home view and affected Button usage.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_compare::comparison_types::{DocumentComparison, EntryClassification, ViewKey};
use mokly_compare::move_types::EntryPair;
use mokly_graph::error::{self, GraphError};
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::evidence::ViewEvidence;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use mokly_model::review_affected::{
    AffectedConsumer, AffectedConsumerAddress, AffectedInstance, AffectedUsageEvidence,
    ComponentUsageContext, ConsumerKind, ReviewSide,
};
use mokly_model::usage::CatalogueUsage;
use mokly_model::wire_props::{ComponentWireValue, StringTag};
use mokly_server::changes::{Accepted, ChangeSource};
use mokly_server::changes_install::ChangeInstallation;
use mokly_server::error::Result;
use mokly_server::publication::Publications;
use mokly_server::snapshot::Snapshot;
use unimock::{MockFn, Unimock, matching};

use super::{DOCUMENT, Harness, assert_no_consumer_lists};
use crate::http::support::host_fixture::accepted_comparison;

pub(super) const COMPONENT: &str = "components/button";

pub(super) fn ready_changes(
    harness: &Harness,
    refused: &Snapshot,
    base_error: Option<GraphError>,
    report: Option<Arc<dyn ChangeSource>>,
) -> Arc<Snapshot> {
    let generation = &harness.generation;
    let head = generation.render(DOCUMENT).unwrap();
    let mut base_usage = head.document.as_ref().unwrap().usage.clone();
    let CatalogueUsage::Ready { instances, .. } = &mut base_usage else {
        panic!("the home fixture must have instance usage");
    };
    let primary = instances
        .iter_mut()
        .find(|instance| instance.id == "primary")
        .unwrap();
    let instance_key = primary.key.clone();
    primary.props_key = "f".repeat(64);
    primary.props.insert(
        "label".into(),
        ComponentWireValue::String(StringTag::Value, "Before".into()),
    );
    let read: error::Result<_> = base_error.map_or(Ok(Some(base_usage)), Err);
    let base = Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(generation.catalogue().clone()),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(generation.plans().clone()),
        RenderGenerationMock::comparison_usage
            .next_call(matching!("home/index.mobile.html"))
            .returns(read),
    ));
    let mut accepted = accepted_comparison(generation);
    let comparison = Arc::get_mut(&mut accepted).unwrap();
    comparison.source = report;
    let result = &mut comparison.result;
    result.before = Arc::new(base);
    let view = DocumentComparison {
        key: ViewKey {
            viewport: Some(Viewport::Mobile),
            color_scheme: ColorScheme::Light,
        },
        before_route: Some(DOCUMENT.into()),
        after_route: Some(DOCUMENT.into()),
        state: ReviewState::Changed,
        ignored_ids: vec![],
        evidence: ViewEvidence {
            rules: vec![],
            resources: vec![],
        },
        same_document: false,
    };
    result.entries = vec![
        classified(
            "home",
            EntryKind::Screen,
            EntryChangeReason::Inputs,
            vec![view],
        ),
        classified(
            COMPONENT,
            EntryKind::Component,
            EntryChangeReason::Implementation,
            vec![],
        ),
    ];
    let component = generation
        .catalogue()
        .model
        .entries
        .iter()
        .position(|entry| entry.metadata.path == COMPONENT)
        .unwrap();
    result.pairing.entries.push(EntryPair {
        before: Some(component),
        after: Some(component),
        moved: false,
    });
    result.review.affected.push(AffectedConsumer {
        changed_component_id: COMPONENT.into(),
        consumer: AffectedConsumerAddress {
            kind: ConsumerKind::Screen,
            path: "home".into(),
        },
        evidence: vec![AffectedUsageEvidence {
            side: ReviewSide::After,
            context: ComponentUsageContext {
                kind: ConsumerKind::Screen,
                entry: Arc::new(ReviewEntryAddress {
                    path: "home".into(),
                    title: "Home & account".into(),
                    props: None,
                    supplied_slots: None,
                }),
                viewport: Viewport::Mobile,
                color_scheme: ColorScheme::Light,
            },
            via: vec![AffectedInstance {
                component_id: COMPONENT.into(),
                instance_key: instance_key.into(),
            }],
        }],
    });
    let cancel = comparison.cancel.clone();
    assert!(
        harness
            .publications
            .changes(
                refused,
                ChangesStatus::Ready,
                Some(&Installed {
                    accepted,
                    detail_ids: BTreeMap::new(),
                }),
                cancel.as_ref(),
            )
            .unwrap()
    );
    let before = harness.publications.current();
    assert_no_consumer_lists(&before);
    before
}

fn classified(
    path: &str,
    kind: EntryKind,
    reason: EntryChangeReason,
    documents: Vec<DocumentComparison>,
) -> EntryClassification {
    EntryClassification {
        kind,
        path: path.into(),
        previous_path: None,
        state: ReviewState::Changed,
        included: true,
        reasons: vec![reason],
        documents,
    }
}

/// A ready classification whose metadata the fixture does not install.
struct Installed {
    accepted: Arc<Accepted>,
    detail_ids: BTreeMap<String, String>,
}

impl ChangeInstallation for Installed {
    fn accepted(&self) -> &Arc<Accepted> {
        &self.accepted
    }

    fn detail_ids(&self) -> &BTreeMap<String, String> {
        &self.detail_ids
    }

    fn install(&self) -> Result<()> {
        Ok(())
    }
}
