//! Index readers enforce the viewer's own-record and per-view eligibility rules.

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::public_reader_tests::{empty_index, screen};
use crate::readers::{ReadError, index};

fn ready(kind: &str, eligible: bool) -> Value {
    json!({"status":"ready","kind":kind,"eligible":eligible})
}

fn fixture(component: bool, removed: bool) -> Value {
    let mut value = empty_index();
    value["changesStatus"] = json!("ready");
    value["baseCommit"] = json!("b".repeat(40));
    let mut entry = screen("entry", None);
    entry["changes"] =
        json!({"status":"ready","kind":if removed {"removed"} else {"changed"},"included":true});
    for view in entry["views"].as_array_mut().unwrap() {
        view["comparison"] = ready("unmodified", false);
    }
    if component {
        entry.as_object_mut().unwrap().remove("useCasePaths");
        entry["kind"] = json!("component");
        entry["slots"] = json!([]);
        entry["suppliedSlots"] = json!([]);
        entry["comparison"] = ready("unmodified", false);
    }
    if removed {
        value["removedEntries"] = json!([{"entry":entry,"folderTitles":[]}]);
    } else {
        value[if component { "components" } else { "screens" }] = json!([entry]);
        value["tree"] = json!([{"kind":"entry","path":"entry"}]);
    }
    value
}

fn entry_mut(value: &mut Value, component: bool, removed: bool) -> &mut Value {
    if removed {
        &mut value["removedEntries"][0]["entry"]
    } else {
        &mut value[if component { "components" } else { "screens" }][0]
    }
}

fn accept(value: &Value) {
    let result = index(&value.to_string())
        .map(|_| ())
        .map_err(|error| error.to_string());
    assert_eq!(result, Ok(()), "{value}");
}

fn reject(value: &Value, violation: ContractViolation, expected: &str) {
    let result = index(&value.to_string());
    let Err(ReadError::Contract { message, .. }) = result else {
        panic!("expected {expected}, got {result:?}");
    };
    assert_eq!(message, violation, "{value}");
    assert_eq!(message.to_string(), expected, "{value}");
}

fn reject_component_record(value: &Value) {
    reject(
        value,
        ContractViolation::ComponentComparisonEligibility,
        "invalid component comparison eligibility",
    );
}

fn assert_record_flag(value: &mut Value, removed: bool, kind: &str, eligible: bool) {
    entry_mut(value, true, removed)["comparison"] = ready(kind, eligible);
    accept(value);
    entry_mut(value, true, removed)["comparison"] = ready(kind, !eligible);
    reject_component_record(value);
}

#[test]
fn current_and_removed_component_records_require_eligible_views() {
    for (removed, kind, ineligible_desktop) in [
        (false, "changed", ready("unmodified", false)),
        (true, "removed", json!({"status":"unavailable"})),
    ] {
        let mut value = fixture(true, removed);
        let entry = entry_mut(&mut value, true, removed);
        entry["views"][0]["comparison"] = ready(kind, false);
        entry["views"][1]["comparison"] = ineligible_desktop;
        assert_record_flag(&mut value, removed, kind, false);

        entry_mut(&mut value, true, removed)["views"][1]["comparison"] = ready(kind, true);
        assert_record_flag(&mut value, removed, kind, true);
        for invalid in ["added", "unmodified"] {
            entry_mut(&mut value, true, removed)["comparison"] = ready(invalid, true);
            reject_component_record(&value);
        }
    }

    let mut value = fixture(true, false);
    let entry = entry_mut(&mut value, true, false);
    entry["colorSchemes"] = json!(["light", "dark"]);
    let views = entry["views"].as_array_mut().unwrap();
    for position in [1, 0] {
        let mut dark = views[position].clone();
        dark["colorScheme"] = json!("dark");
        dark["comparison"] = ready("added", false);
        views.insert(position + 1, dark);
    }
    assert_record_flag(&mut value, false, "changed", false);
}

#[test]
fn current_and_removed_views_require_eligibility_to_match_selectable_frames() {
    for removed in [false, true] {
        for (component, position, kind, eligible) in [
            (true, 0, "changed", false),
            (true, 0, "removed", false),
            (true, 1, "changed", true),
            (true, 1, "removed", true),
            (true, 1, "added", false),
            (true, 1, "unmodified", false),
            (false, 0, "changed", true),
            (false, 0, "removed", false),
            (false, 0, "added", false),
            (false, 0, "unmodified", false),
            (false, 1, "changed", true),
        ] {
            let mut value = fixture(component, removed);
            let record_kind = if removed { "removed" } else { "changed" };
            let entry = entry_mut(&mut value, component, removed);
            entry["views"][position]["comparison"] = ready(kind, eligible);
            if component {
                entry["comparison"] = ready(record_kind, eligible);
            }
            accept(&value);

            let entry = entry_mut(&mut value, component, removed);
            entry["views"][position]["comparison"] = ready(kind, !eligible);
            if component {
                entry["comparison"] = ready(record_kind, !eligible);
            }
            reject(
                &value,
                ContractViolation::ComparisonEligibility,
                "invalid comparison eligibility",
            );
        }
    }
}
