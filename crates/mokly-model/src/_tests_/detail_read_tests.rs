//! A read keeps each table record once: views borrow it, and each check runs once for it.

use serde_json::{Value, json};

use crate::detail_keys::key_computations;
use crate::detail_records::props_decodes;
use crate::detail_usage_read::UsageRead;
use crate::family_validation::FamilyValidation;
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError};
use crate::usage::ComponentInputOwner;
use crate::usage_schemas::schema_validations;

fn fixtures() -> Value {
    serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap()
}

/// The fixture screen family with two table instances, which each of its four views names.
fn family() -> Value {
    let mut family = fixtures()["current"]["product/browse/home"].clone();
    let action = |id: &str| {
        json!({"id":id,"componentId":"components/action","owner":{"kind":"entry"},
            "props":{"label":["string","Go"]}})
    };
    family["records"] = json!({"instances":[action("action"), action("action-2")],"slots":[],
        "ranges":[{"id":"r-0","target":{"kind":"instance","instance":0}},
            {"id":"r-1","target":{"kind":"instance","instance":1}}]});
    for entry in family["entries"].as_array_mut().unwrap() {
        for view in entry["views"].as_array_mut().unwrap() {
            view["usage"] = json!({"status":"ready","instances":[0,1],"slots":[],"ranges":[0,1]});
        }
    }
    family
}

#[test]
fn a_live_marker_is_unknown_on_a_current_detail_view() {
    let mut family = fixtures()["current"]["product/browse/home"].clone();
    let expected = readers::detail(&family.to_string()).unwrap();
    family["entries"][0]["views"][0]["live"] = json!(true);
    let text = family.to_string();
    assert!(matches!(
        readers::detail(&text),
        Err(ReadError::Contract {
            message: ContractViolation::UnknownField,
            ..
        })
    ));
    assert_eq!(readers::detail_lenient(&text).unwrap(), expected);
}

#[test]
fn a_live_marker_is_unknown_on_a_historical_view() {
    let mut historical = fixtures()["removed"]
        .as_object()
        .unwrap()
        .values()
        .find(|file| file["path"] == "product/browse/home/retired")
        .unwrap()
        .clone();
    let expected = readers::detail(&historical.to_string()).unwrap();
    historical["entries"][0]["views"][0]["live"] = json!(true);
    let text = historical.to_string();
    assert!(matches!(
        readers::detail(&text),
        Err(ReadError::Contract {
            message: ContractViolation::UnknownField,
            ..
        })
    ));
    assert_eq!(readers::detail_lenient(&text).unwrap(), expected);
}

#[test]
fn a_view_that_names_one_record_many_times_reads_that_one_record() {
    let mut text = family();
    text["entries"][0]["views"][0]["usage"]["instances"] = json!(vec![0; 1000]);
    for read in [readers::detail, readers::detail_lenient] {
        let (decodes, keys) = (props_decodes(), key_computations());
        let file = read(&text.to_string()).unwrap();
        assert_eq!(
            (props_decodes() - decodes, key_computations() - keys),
            (2, 2),
            "one props decode and one key for each of the 2 table records, not for each of the 1006 references"
        );
        let shared = &file.instances()[0];
        let views: Vec<_> = file.entries().flat_map(|entry| entry.views()).collect();
        let UsageRead::Ready { instances, .. } = views[0].usage() else {
            panic!("expected ready usage");
        };
        assert_eq!(instances.len(), 1000);
        assert!(
            instances
                .iter()
                .all(|instance| std::ptr::eq(instance.record, shared))
        );
        for view in &views[1..] {
            let UsageRead::Ready { instances, .. } = view.usage() else {
                panic!("expected ready usage");
            };
            let named = instances
                .iter()
                .filter(|instance| std::ptr::eq(instance.record, shared))
                .count();
            assert_eq!(named, 1, "each other view borrows the same table record");
        }
    }
}

#[test]
fn a_family_check_validates_the_schema_of_each_table_record_once() {
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let component =
        readers::detail(&fixtures()["current"]["components/action"].to_string()).unwrap();
    let file = readers::detail(&family().to_string()).unwrap();
    let mut validation = FamilyValidation::new(&index, [&component]);
    let start = schema_validations();
    validation.validate_family(&file).unwrap();
    assert_eq!(
        schema_validations() - start,
        2,
        "one schema validation for each of the 2 table records, not for each of the 8 references"
    );
}

/// Each record of the chain is owned by the one before it in the chain. The table lists the
/// chain from its deepest record, so the key of the first table record needs every other key.
#[test]
fn a_long_owner_chain_decodes_without_recursion() {
    const LENGTH: usize = 50_000;
    let mut text = family();
    let instances: Vec<_> = (0..LENGTH)
        .map(|position| {
            let owner = if position + 1 == LENGTH {
                json!({"kind":"entry"})
            } else {
                json!({"kind":"instance","instance":position + 1})
            };
            json!({"id":format!("action-{position}"),"componentId":"components/action",
                "owner":owner,"props":{}})
        })
        .collect();
    text["records"] = json!({"instances":instances,"slots":[],"ranges":[]});
    for entry in text["entries"].as_array_mut().unwrap() {
        for view in entry["views"].as_array_mut().unwrap() {
            view["usage"] = json!({"status":"ready","instances":[0],"slots":[],"ranges":[]});
        }
    }
    let file = match readers::detail_lenient(&text.to_string()) {
        Ok(file) => file,
        Err(error) => panic!("a valid owner chain of {LENGTH} records must decode: {error}"),
    };
    let table = file.instances();
    assert_eq!(table.len(), LENGTH);
    assert_eq!(
        table[0].owner,
        ComponentInputOwner::Instance {
            instance_key: table[1].key.clone(),
        }
    );
    assert_eq!(table[LENGTH - 1].owner, ComponentInputOwner::Entry);
}
