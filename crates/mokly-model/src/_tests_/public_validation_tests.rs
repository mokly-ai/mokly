//! The index reader rejects a variant without a parent of its own kind one level up, and a use
//! case relation that only one of its sides lists, each with the violation of its own check.
//!
//! Each case adds or edits one record of the fixture index, which the reader accepts. An added
//! variant has no tree node, but the tree check runs after these checks, so it never gives the
//! first answer.

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError};

/// The answer of the strict reader: `Ok` when it accepts an index, else the boundary and the
/// violation of a contract error, or `None` for an error of another kind.
type Outcome = Result<(), Option<(&'static str, ContractViolation)>>;

/// The fixture catalogue index after one edit.
fn fixture_with(edit: impl FnOnce(&mut Value)) -> Value {
    let mut index: Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    edit(&mut index);
    index
}

/// The record at `path` in the record list `list` of `index`.
fn record<'a>(index: &'a mut Value, list: &str, path: &str) -> &'a mut Value {
    index[list]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|record| record["path"] == path)
        .unwrap_or_else(|| panic!("the fixture has no record {path} in {list}"))
}

/// The fixture index with a copy of the variant at `template` in `list`, at `path` with the
/// parent `parent`.
fn with_variant(list: &str, template: &str, path: &str, parent: &str) -> Value {
    fixture_with(|index| {
        let mut variant = record(index, list, template).clone();
        variant["path"] = json!(path);
        variant["variantOf"] = json!(parent);
        index[list].as_array_mut().unwrap().push(variant);
    })
}

/// Read `index` with the strict reader.
fn outcome(index: &Value) -> Outcome {
    match readers::index(&index.to_string()) {
        Ok(_) => Ok(()),
        Err(ReadError::Contract { boundary, message }) => Err(Some((boundary, message))),
        Err(_) => Err(None),
    }
}

/// Require the strict reader to reject the index of each case with `violation`.
fn assert_rejected(cases: &[(&str, Value)], violation: ContractViolation) {
    let outcomes: Vec<(&str, Outcome)> = cases
        .iter()
        .map(|(case, index)| (*case, outcome(index)))
        .collect();
    let expected: Vec<(&str, Outcome)> = cases
        .iter()
        .map(|(case, _)| (*case, Err(Some(("catalogue index", violation)))))
        .collect();
    assert_eq!(outcomes, expected);
}

#[test]
fn rejects_a_screen_variant_without_a_screen_parent_one_level_up() {
    let variant = |path: &str, parent: &str| {
        with_variant("screens", "product/browse/home/empty", path, parent)
    };
    assert_rejected(
        &[
            (
                "a variant of a missing screen",
                variant("product/browse/missing/empty", "product/browse/missing"),
            ),
            (
                "a variant of a screen variant",
                variant(
                    "product/browse/home/empty/more",
                    "product/browse/home/empty",
                ),
            ),
            (
                "a variant of a component",
                variant("components/action/screen", "components/action"),
            ),
            (
                "a variant of a screen path in another letter case",
                variant("product/browse/Home/full", "product/browse/Home"),
            ),
            (
                "a variant outside the path of its parent",
                variant("product/browse/empty", "product/browse/home"),
            ),
        ],
        ContractViolation::ScreenVariant,
    );
}

#[test]
fn rejects_a_component_variant_without_a_component_parent_one_level_up() {
    let variant = |path: &str, parent: &str| {
        with_variant("components", "components/action/default", path, parent)
    };
    assert_rejected(
        &[
            (
                "a variant of a missing component",
                variant("components/missing/default", "components/missing"),
            ),
            (
                "a variant of a component variant",
                variant(
                    "components/action/default/more",
                    "components/action/default",
                ),
            ),
            (
                "a variant of a screen",
                variant("product/browse/home/action", "product/browse/home"),
            ),
            (
                "a variant of a component path in another letter case",
                variant("components/Action/more", "components/Action"),
            ),
            (
                "a variant outside the path of its parent",
                variant("components/default", "components/action"),
            ),
        ],
        ContractViolation::ComponentVariant,
    );
}

#[test]
fn rejects_a_screen_that_lists_a_use_case_without_a_step_for_the_screen() {
    let listing = |paths: Value| {
        fixture_with(|index| {
            record(index, "screens", "product/browse/home/empty")["useCasePaths"] = paths;
        })
    };
    assert_rejected(
        &[
            ("a missing use case", listing(json!(["missing"]))),
            (
                "a use case without a step for the screen",
                listing(json!(["tour"])),
            ),
        ],
        ContractViolation::FlowMembership,
    );
}

#[test]
fn rejects_a_use_case_step_without_a_screen_that_lists_the_use_case() {
    let with_step = |screen: &str| {
        fixture_with(|index| {
            let steps = &mut record(index, "useCases", "tour")["steps"];
            steps
                .as_array_mut()
                .unwrap()
                .push(json!({ "screenPath": screen }));
        })
    };
    assert_rejected(
        &[
            ("a step that names a page", with_step("guide")),
            (
                "a step whose screen does not list the use case",
                with_step("product/browse/home/empty"),
            ),
        ],
        ContractViolation::FlowStep,
    );
}
