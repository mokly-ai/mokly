//! Both readers stop on a position outside its table, in a view list or in a table record.

use mokly_model::read_contract::ContractViolation;
use mokly_model::readers::{self, ReadError};
use serde_json::{Value, json};

/// The shared valid family. Its views name every record of its table, each instance and slot
/// has an entry owner, and no slot is forwarded.
const FAMILY: &str = include_str!("../../../../docs/protocol/fixtures/detail-records/family.json");

/// The outcome of the strict reader and of the lenient reader for one file.
fn read_both(text: &str) -> [Result<(), ReadError>; 2] {
    [readers::detail(text), readers::detail_lenient(text)].map(|result| result.map(|_| ()))
}

/// Each case sets one field of the valid family, which it adds when the family lacks it, to name
/// the position that equals the length of its table: the slot list and the range list of a
/// view, the owner of an instance, the receiving instance, the owner and the source slot of a
/// slot, and the instance target and the slot target of a range. That position is the only
/// fault of the file.
#[test]
fn both_readers_stop_on_a_view_or_record_position_outside_its_table() {
    let base = read_both(FAMILY);
    assert!(base.iter().all(Result::is_ok), "the family reads: {base:?}");
    let family: Value = serde_json::from_str(FAMILY).unwrap();
    let length = |table: &str| family["records"][table].as_array().unwrap().len();
    let (instances, slots, ranges) = (length("instances"), length("slots"), length("ranges"));
    let listed = |pointer: &'static str, position: usize| {
        let mut positions = family.pointer(pointer).unwrap().clone();
        positions.as_array_mut().unwrap().push(json!(position));
        (pointer, positions)
    };
    let at_instance = json!({"kind": "instance", "instance": instances});
    let at_slot = json!({"kind": "slot", "slot": slots});
    let cases = [
        listed("/entries/1/views/1/usage/slots", slots),
        listed("/entries/1/views/1/usage/ranges", ranges),
        ("/records/instances/0/owner", at_instance.clone()),
        ("/records/slots/0/instance", json!(instances)),
        ("/records/slots/0/owner", at_instance.clone()),
        ("/records/slots/0/sourceSlot", json!(slots)),
        ("/records/ranges/0/target", at_instance),
        ("/records/ranges/1/target", at_slot),
    ];
    for (pointer, position) in cases {
        let (parent, field) = pointer.rsplit_once('/').unwrap();
        let mut file = family.clone();
        file.pointer_mut(parent).unwrap()[field] = position.clone();
        let results = read_both(&file.to_string());
        assert!(
            results.iter().all(|result| matches!(
                result,
                Err(ReadError::Contract {
                    message: ContractViolation::UsageReference,
                    ..
                })
            )),
            "{pointer} = {position}, read by detail and detail_lenient: {results:?}"
        );
    }
}
