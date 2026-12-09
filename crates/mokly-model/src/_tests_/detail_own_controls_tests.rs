//! A component variant's own controls: both readers keep them only on a component variant of a
//! family file, and check them as they check the head's controls.

use serde_json::{Value, json};

use crate::detail_read::DetailFileRead;
use crate::family_validation::FamilyValidation;
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError, reader_fixtures};

fn violation(error: ReadError) -> ContractViolation {
    match error {
        ReadError::Contract { message, .. } => message,
        other => panic!("expected a contract violation: {other}"),
    }
}

/// For each member in file order: the controls that it uses, and the own controls that it holds.
fn member_controls(file: &DetailFileRead) -> Vec<(Option<Value>, Option<Value>)> {
    file.entries()
        .map(|entry| {
            (
                entry
                    .member_controls()
                    .map(|member| serde_json::to_value(member.controls).unwrap()),
                entry
                    .own_controls()
                    .map(|own| serde_json::to_value(own).unwrap()),
            )
        })
        .collect()
}

#[test]
fn both_readers_and_the_family_check_keep_a_variants_own_controls() {
    let fixtures: Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap();
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let head = json!({"label":{"kind":"text","label":"Label"}});
    let own = json!({"label":{"kind":"text","label":"Default label","maxLength":8}});
    let families = [own.clone(), head.clone()].map(|controls| {
        let mut family = fixtures["current"]["components/action"].clone();
        family["entries"][1]["controls"] = controls;
        family.to_string()
    });
    for read in [readers::detail, readers::detail_lenient] {
        let outcomes = families.each_ref().map(|text| {
            read(text)
                .and_then(|file| {
                    FamilyValidation::new(&index, [&file]).validate_family(&file)?;
                    Ok(member_controls(&file))
                })
                .map_err(violation)
        });
        assert_eq!(
            outcomes,
            [
                Ok(vec![
                    (Some(head.clone()), None),
                    (Some(own.clone()), Some(own.clone())),
                ]),
                Ok(vec![
                    (Some(head.clone()), None),
                    (Some(head.clone()), Some(head.clone())),
                ]),
            ],
            "a variant with other controls, then a variant with a copy of the head's"
        );
    }
}

#[test]
fn own_controls_that_do_not_name_exactly_the_keys_of_the_order_are_refused() {
    let family = reader_fixtures::detail("components/action");
    let head = family["controls"].clone();
    let mut missing = head.clone();
    missing.as_object_mut().unwrap().remove("tone");
    let mut extra = head.clone();
    extra["extra"] = json!({"kind":"boolean"});
    let mut outside = missing.clone();
    outside["mood"] = head["tone"].clone();
    for (case, own) in [
        ("a key of the order is missing", missing),
        ("a key outside the order is added", extra),
        ("a key of the order is renamed", outside),
    ] {
        let mut file = family.clone();
        file["entries"][1]["controls"] = own;
        for read in [readers::detail, readers::detail_lenient] {
            assert_eq!(
                read(&file.to_string()).map(|_| ()).map_err(violation),
                Err(ContractViolation::ControlOrder),
                "{case}"
            );
        }
    }
}

#[test]
fn controls_outside_a_component_variant_keep_the_answers_of_an_unknown_field() {
    for (case, path, position) in [
        ("a screen variant", "product/browse/home", 1),
        ("a component parent", "components/action", 0),
        ("a removed entry", "product/browse/home/retired", 0),
        ("a page", "guide", 0),
    ] {
        let plain = reader_fixtures::detail(path);
        let expected = readers::detail(&plain.to_string()).unwrap();
        for controls in [json!({"label":{"kind":"text"}}), json!(5)] {
            let mut file = plain.clone();
            file["entries"][position]["controls"] = controls;
            let text = file.to_string();
            assert_eq!(
                readers::detail(&text).map(|_| ()).map_err(violation),
                Err(ContractViolation::UnknownField),
                "strict: {case}"
            );
            assert_eq!(
                readers::detail_lenient(&text).ok().as_ref(),
                Some(&expected),
                "lenient ignores the field: {case}"
            );
        }
    }
}
