//! Current details follow their own index record's ready and included membership.

use crate::axes::EntryKind;
use crate::public_detail::EntryDetail;
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::{CatalogueChanges, ChangeKind, ComparisonSelection};
use crate::read_contract::ContractViolation;
use crate::readers::reader_fixtures::current_details;
use crate::readers::{self, ReadError};
use crate::review::ReviewEntryAddress;
use crate::usage::CatalogueUsage;

use super::validate;

fn fixture(kind: EntryKind, changes: CatalogueChanges) -> (CatalogueReadModel, EntryDetail) {
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let (entry, visual) = match kind {
        EntryKind::Screen => {
            let record = index.screens[0].fields_mut();
            (&mut record.entry, Some(&mut record.visual))
        }
        EntryKind::Component => {
            let record = index.components[0].fields_mut();
            (&mut record.entry, Some(&mut record.visual))
        }
        EntryKind::Page => (&mut index.pages[0].entry, None),
        EntryKind::Document => (&mut index.documents[0].entry, None),
        EntryKind::UseCase => (&mut index.use_cases[0].entry, None),
    };
    let based = visual.is_some()
        && matches!(changes, CatalogueChanges::Ready { kind, .. } if kind != ChangeKind::Added);
    entry.changes = changes;
    let path = entry.path.clone();
    let mut detail = current_details().remove(&path).unwrap();
    detail.reasons = None;
    detail.before = based.then(|| ReviewEntryAddress {
        path,
        title: entry.title.clone(),
        props: None,
        supplied_slots: None,
    });
    for (view, detail_view) in visual
        .into_iter()
        .flat_map(|visual| &mut visual.views)
        .zip(&mut detail.views)
    {
        view.comparison = ComparisonSelection::Unavailable;
        detail_view.usage = CatalogueUsage::Pending;
        detail_view.state = None;
        detail_view.ignored_ids = None;
        detail_view.resource_evidence = None;
        detail_view.same_document = None;
    }
    (index, detail)
}

#[test]
fn every_entry_kind_requires_reasons_exactly_for_ready_included_membership() {
    for kind in [
        EntryKind::Screen,
        EntryKind::Component,
        EntryKind::Page,
        EntryKind::Document,
        EntryKind::UseCase,
    ] {
        for changes in [
            CatalogueChanges::Ready {
                kind: ChangeKind::Changed,
                included: true,
            },
            CatalogueChanges::Ready {
                kind: ChangeKind::Unmodified,
                included: true,
            },
            CatalogueChanges::Ready {
                kind: ChangeKind::Unmodified,
                included: false,
            },
            CatalogueChanges::Preparing,
            CatalogueChanges::Pending,
            CatalogueChanges::Unavailable,
            CatalogueChanges::Disabled,
        ] {
            let included = matches!(changes, CatalogueChanges::Ready { included: true, .. });
            let (index, mut detail) = fixture(kind, changes);
            for present in [false, true] {
                detail.reasons = present.then(Vec::new);
                let result = validate(&detail, &index, &current_details());
                if present == included {
                    result.unwrap();
                } else {
                    assert!(
                        matches!(
                            result,
                            Err(ReadError::Contract {
                                message: ContractViolation::DetailReasonsPresence,
                                ..
                            })
                        ),
                        "{kind:?}, included {included}, present {present}: {result:?}"
                    );
                }
            }
        }
    }
}
