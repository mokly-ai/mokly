//! Check the live marker on current views and refuse invalid or historical markers.

use serde_json::{Value, json};

use crate::public_index::True;
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError, reader_fixtures};

#[test]
fn a_live_marker_describes_only_the_named_current_view() {
    let mut value = reader_fixtures::index();
    value["screens"][0]["views"][0]["live"] = json!(true);
    value["components"][0]["views"][0]["live"] = json!(true);
    for read in [readers::index, readers::index_lenient] {
        let index = read(&value.to_string()).unwrap();
        assert_eq!(index.screens[0].fields().visual.views[0].live, Some(True));
        assert_eq!(
            index.components[0].fields().visual.views[0].live,
            Some(True)
        );
        assert!(
            index.screens[0].fields().visual.views[1..]
                .iter()
                .all(|view| view.live.is_none())
        );
        assert_eq!(serde_json::to_value(&index).unwrap(), value);
    }
}

#[test]
fn a_live_marker_must_be_true_and_belong_to_a_current_view() {
    for read in [readers::index, readers::index_lenient] {
        for invalid in [json!(false), Value::Null, json!("true")] {
            let mut value = reader_fixtures::index();
            value["screens"][0]["views"][0]["live"] = invalid;
            assert!(matches!(
                read(&value.to_string()),
                Err(ReadError::Invalid {
                    boundary: "catalogue index",
                    ..
                })
            ));
        }
    }
    let mut value = reader_fixtures::index();
    let historical = value["removedEntries"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|record| record["entry"]["views"].is_array())
        .unwrap();
    historical["entry"]["views"][0]["live"] = json!(true);
    for read in [readers::index, readers::index_lenient] {
        assert!(matches!(
            read(&value.to_string()),
            Err(ReadError::Contract {
                message: ContractViolation::UnknownField,
                ..
            })
        ));
    }
}
