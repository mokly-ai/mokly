//! A current detail is valid only within one exact index fence and view set.

use serde_json::{Value, json};

use crate::family_validation::FamilyValidation;
use crate::read_contract::ContractViolation;
use crate::readers;
use crate::readers::ReadError;
use crate::readers::reader_fixtures::current_details;
use crate::usage::CatalogueUsage;

use super::validate;

#[test]
fn lenient_families_require_the_parent_and_all_variants_in_index_order() {
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let parent_path = "product/browse/home";
    let variant_path = "product/browse/home/empty";
    let second_path = "product/browse/home/another";
    let mut second = index
        .screens
        .iter()
        .find(|screen| screen.fields().entry.path == variant_path)
        .unwrap()
        .clone();
    second.fields_mut().entry.path = second_path.into();
    index.screens.push(second);
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap();
    let mut family = fixture["current"][parent_path].clone();
    let parent = family["entries"][0].clone();
    let variant = family["entries"][1].clone();
    let mut second = variant.clone();
    second["path"] = json!(second_path);
    family["entries"] = json!([parent, variant, second]);
    let component = readers::detail(&fixture["current"]["components/action"].to_string()).unwrap();
    let mut validation = FamilyValidation::new(&index, [&component]);
    let complete = readers::detail_lenient(&family.to_string()).unwrap();
    validation.validate_family(&complete).unwrap();

    let mut missing_variant = family.clone();
    missing_variant["entries"] = json!([parent]);
    let mut variant_head = family.clone();
    variant_head["path"] = json!(variant_path);
    variant_head["entries"] = json!([variant]);
    family["entries"] = json!([parent, second, variant]);
    let results = [missing_variant, variant_head, family].map(|file| {
        let file = readers::detail_lenient(&file.to_string()).unwrap();
        validation
            .validate_family(&file)
            .map_err(|error| match error {
                ReadError::Contract { message, .. } => message,
                other => panic!("expected a contract error: {other}"),
            })
    });
    assert_eq!(results, [Err(ContractViolation::DetailFence); 3]);
}

#[test]
fn control_order_names_every_editable_prop_once() {
    let details = current_details();
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let mut detail = details["components/action"].clone();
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
fn an_in_memory_variant_holds_own_controls_that_name_its_familys_control_order() {
    let details = current_details();
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let outcomes = [
        json!({"label":{"kind":"text","label":"Default label","maxLength":8}}),
        json!({"other":{"kind":"text"}}),
    ]
    .map(|controls| {
        let mut variant = details["components/action/default"].clone();
        variant.controls = Some(serde_json::from_value(controls).unwrap());
        validate(&variant, &index, &details).map_err(|error| match error {
            ReadError::Contract { message, .. } => message,
            other => panic!("expected a contract violation: {other}"),
        })
    });
    assert_eq!(outcomes, [Ok(()), Err(ContractViolation::ControlOrder)]);
}

#[test]
fn identity_deployment_revision_kind_and_view_order_are_fenced() {
    let details = current_details();
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    for entry in &mut index.screens {
        for view in &mut entry.fields_mut().visual.views {
            view.comparison = crate::public_metadata::ComparisonSelection::Unavailable;
        }
    }
    let screen = index.screens[0].fields();
    let mut detail = details[&screen.entry.path].clone();
    for view in &mut detail.views {
        view.usage = CatalogueUsage::Pending;
        view.state = None;
        view.ignored_ids = None;
        view.resource_evidence = None;
        view.same_document = None;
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
    let mut parent = details["components/action"].clone();
    parent.workspace.as_mut().unwrap().used_by = None;
    assert!(matches!(
        validate(&parent, &index, &details),
        Err(ReadError::Contract {
            message: ContractViolation::Workspace,
            ..
        })
    ));

    let mut variant = details["components/action/default"].clone();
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
