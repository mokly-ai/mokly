//! A family check rejects a read file for each usage, fence and member defect, with the
//! violation of the one check that the defect breaks.

use serde_json::{Value, json};

use crate::family_validation::FamilyValidation;
use crate::public_index::CatalogueReadModel;
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError};

/// The slot name that the index declares on `components/action` for these cases.
const SLOT: &str = "children";

fn details() -> Value {
    serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap()
}

/// The fixture index, with the slot `children` declared on `components/action`.
fn index_with_slot() -> CatalogueReadModel {
    let mut index: Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let action = index["components"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|component| component["path"] == "components/action")
        .unwrap();
    action["slots"] = json!([SLOT]);
    readers::index(&index.to_string()).unwrap()
}

/// A `components/action` table instance with a valid label, owned by the entry or by the
/// table instance at `owner`.
fn action(id: &str, owner: Option<usize>) -> Value {
    let owner = match owner {
        None => json!({"kind":"entry"}),
        Some(instance) => json!({"kind":"instance","instance":instance}),
    };
    json!({"id":id,"componentId":"components/action","owner":owner,
        "props":{"label":["string","Go"]}})
}

/// The region `r-{instance}` around the table instance at `instance`.
fn range(instance: usize) -> Value {
    json!({"id":format!("r-{instance}"),"target":{"kind":"instance","instance":instance}})
}

/// The slot `children` of the table instance at `instance`, which the entry fills.
fn slot(instance: usize) -> Value {
    json!({"instance":instance,"name":SLOT,"owner":{"kind":"entry"}})
}

/// Give every view of the family the same ready usage, by table position.
fn set_usage(family: &mut Value, instances: &[usize], slots: &[usize], ranges: &[usize]) {
    for entry in family["entries"].as_array_mut().unwrap() {
        for view in entry["views"].as_array_mut().unwrap() {
            view["usage"] =
                json!({"status":"ready","instances":instances,"slots":slots,"ranges":ranges});
        }
    }
}

/// The fixture screen family `product/browse/home` after one edit. Unedited, it is valid
/// against the index: each of its four views names the two entry-owned table instances
/// `action` and `action-2` and a region around each.
fn family_with(edit: impl FnOnce(&mut Value)) -> Value {
    let mut family = details()["current"]["product/browse/home"].clone();
    family["records"] = json!({"instances":[action("action", None), action("action-2", None)],
        "slots":[],"ranges":[range(0), range(1)]});
    set_usage(&mut family, &[0, 1], &[], &[0, 1]);
    edit(&mut family);
    family
}

/// The positions of the table slots in ascending key order, by the keys that the reader
/// computes.
fn slots_by_key(family: &Value) -> Vec<usize> {
    let file = readers::detail(&family.to_string()).unwrap();
    let mut positions: Vec<usize> = (0..file.slots().len()).collect();
    positions.sort_by_key(|position| &file.slots()[*position].key);
    positions
}

/// Each case adds one defect to a valid family: its file passes when the named check goes.
#[test]
fn a_family_check_rejects_each_usage_fence_and_member_defect() {
    let index = index_with_slot();
    let component =
        readers::detail(&details()["current"]["components/action"].to_string()).unwrap();
    let revision = index.revision;
    let cases = [
        (
            "an order-1 instance before an order-0 instance of another scope",
            family_with(|family| {
                let records = &mut family["records"];
                records["instances"]
                    .as_array_mut()
                    .unwrap()
                    .push(action("inner", Some(0)));
                records["ranges"].as_array_mut().unwrap().push(range(2));
                set_usage(family, &[0, 1, 2], &[], &[0, 1, 2]);
            }),
            ContractViolation::UsageOrder,
        ),
        (
            "one record listed twice in a view",
            family_with(|family| set_usage(family, &[0, 1, 1], &[], &[0, 1])),
            ContractViolation::UsageOrder,
        ),
        (
            "two table records with one key in one view",
            family_with(|family| family["records"]["instances"][1]["id"] = json!("action")),
            ContractViolation::UsageOrder,
        ),
        (
            "slots out of key order",
            family_with(|family| {
                family["records"]["slots"] = json!([slot(0), slot(1)]);
                let mut slots = slots_by_key(family);
                slots.reverse();
                set_usage(family, &[0, 1], &slots, &[0, 1]);
            }),
            ContractViolation::UsageKey,
        ),
        (
            "an owner that the view lacks",
            family_with(|family| {
                family["records"]["instances"][0] = action("action", Some(1));
                set_usage(family, &[0], &[], &[0]);
            }),
            ContractViolation::UsageReference,
        ),
        (
            "a cycle of source slots",
            family_with(|family| {
                let (mut first, mut second) = (slot(0), slot(1));
                first["sourceSlot"] = json!(1);
                second["sourceSlot"] = json!(0);
                family["records"]["slots"] = json!([first, second]);
                let slots = slots_by_key(family);
                set_usage(family, &[0, 1], &slots, &[0, 1]);
            }),
            ContractViolation::UsageCycle,
        ),
        (
            "an unknown component in the table",
            family_with(|family| {
                family["records"]["instances"][1]["componentId"] = json!("components/missing");
            }),
            ContractViolation::UsageReference,
        ),
        (
            "a bad local id",
            family_with(|family| family["records"]["instances"][1]["id"] = json!("action_2")),
            ContractViolation::UsageKey,
        ),
        (
            "props that break the component schema",
            family_with(|family| {
                family["records"]["instances"][1]["props"] = json!({"label":["boolean",true]});
            }),
            ContractViolation::UsageProps,
        ),
        (
            "a revision one above the index revision",
            family_with(|family| family["revision"] = json!(revision + 1)),
            ContractViolation::DetailFence,
        ),
        (
            "a detail id that differs from the index record",
            family_with(|family| family["detailId"] = json!("f".repeat(64))),
            ContractViolation::DetailFence,
        ),
        (
            "the parent's reasons on a variant that the index does not include",
            family_with(|family| {
                let reasons = family["entries"][0]["reasons"].clone();
                family["entries"][1]["reasons"] = reasons;
            }),
            ContractViolation::DetailReasonsPresence,
        ),
        (
            "a component variant's props that break its parent's schema",
            {
                let mut family = details()["current"]["components/action"].clone();
                family["entries"][1]["props"] = json!({"label":["boolean",true]});
                family
            },
            ContractViolation::PropsSchema,
        ),
    ];
    let outcomes: Vec<_> = cases
        .iter()
        .map(|(case, family, _)| {
            let file = readers::detail(&family.to_string())
                .unwrap_or_else(|error| panic!("{case}: the reader must accept the file: {error}"));
            let outcome = FamilyValidation::new(&index, [&component])
                .validate_family(&file)
                .map_err(|error| match error {
                    ReadError::Contract { message, .. } => message,
                    other => panic!("{case}: expected a contract violation: {other}"),
                });
            (*case, outcome)
        })
        .collect();
    let expected: Vec<_> = cases
        .iter()
        .map(|(case, _, violation)| (*case, Err(*violation)))
        .collect();
    assert_eq!(outcomes, expected);
}
