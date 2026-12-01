//! A current detail is valid only within one exact index fence and view set.

use crate::read_contract::ContractViolation;
use crate::readers;
use crate::readers::ReadError;
use crate::readers::reader_fixtures::current_details;
use crate::usage::CatalogueUsage;

use super::validate;

#[test]
fn control_order_names_every_editable_prop_once() {
    let details = current_details();
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let fixtures: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap();
    let mut detail =
        readers::detail(&fixtures["current"]["components/action"].to_string()).unwrap();
    validate(&detail, &index, &details).unwrap();
    for order in [
        None,
        Some(vec![]),
        Some(vec!["missing".into()]),
        Some(vec!["label".into(), "label".into()]),
    ] {
        detail.control_order = order;
        assert!(matches!(
            validate(&detail, &index, &details),
            Err(ReadError::Contract {
                message: ContractViolation::ControlOrder,
                ..
            })
        ));
    }
}

#[test]
fn identity_deployment_revision_kind_and_view_order_are_fenced() {
    let details = current_details();
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    for entry in &mut index.screens {
        for view in &mut entry.visual.views {
            view.comparison = crate::public_metadata::ComparisonSelection::Unavailable;
        }
    }
    let screen = &index.screens[0];
    let mut detail = details[&screen.entry.path].clone();
    for view in &mut detail.views {
        view.usage = CatalogueUsage::Pending;
        view.state = None;
        view.ignored_ids = None;
        view.resource_evidence = None;
    }
    validate(&detail, &index, &details).unwrap();
    for mutation in 0..7 {
        let mut candidate = detail.clone();
        match mutation {
            0 => candidate.identity.id = "0".repeat(64),
            1 => candidate.detail_id = "f".repeat(64),
            2 => candidate.revision = Some(index.revision + 1),
            3 => candidate.entry.kind = crate::axes::EntryKind::Component,
            4 => {
                candidate.views.pop();
            }
            5 => candidate.before = None,
            _ => candidate.views.reverse(),
        }
        assert!(
            validate(&candidate, &index, &details).is_err(),
            "mutation {mutation}"
        );
    }
}

#[test]
fn workspace_lists_stay_on_parents_and_are_rejected_on_variants() {
    let details = current_details();
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let fixtures: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap();
    let mut parent =
        readers::detail(&fixtures["current"]["components/action"].to_string()).unwrap();
    parent.workspace.as_mut().unwrap().used_by = None;
    assert!(matches!(
        validate(&parent, &index, &details),
        Err(ReadError::Contract {
            message: ContractViolation::Workspace,
            ..
        })
    ));

    let mut variant =
        readers::detail(&fixtures["current"]["components/action/default"].to_string()).unwrap();
    let workspace = variant.workspace.as_mut().unwrap();
    workspace.used_by = Some(Vec::new());
    workspace.affected = Some(Vec::new());
    assert!(matches!(
        validate(&variant, &index, &details),
        Err(ReadError::Contract {
            message: ContractViolation::Workspace,
            ..
        })
    ));
}
