//! File ownership is part of the typed index record shape.

use serde_json::json;

use crate::public_index::CatalogueReadModel;
use crate::readers::reader_fixtures;

#[test]
fn index_record_types_require_ids_exactly_at_file_owners() {
    let fixture = reader_fixtures::index();
    let decoded: CatalogueReadModel = serde_json::from_value(fixture.clone()).unwrap();
    assert_eq!(serde_json::to_value(decoded).unwrap(), fixture);
    let mut accepted = Vec::new();
    for (pointer, owns_file) in [
        ("/screens/1", true),
        ("/components/0", true),
        ("/pages/0", true),
        ("/documents/0", true),
        ("/useCases/0", true),
        ("/removedEntries/0/entry", true),
        ("/removedEntries/1/entry", true),
        ("/screens/2", false),
        ("/components/1", false),
    ] {
        let mut invalid = fixture.clone();
        let record = invalid.pointer_mut(pointer).unwrap();
        if owns_file {
            record.as_object_mut().unwrap().remove("detailId").unwrap();
        } else {
            record["detailId"] = json!("a".repeat(64));
        }
        if serde_json::from_value::<CatalogueReadModel>(invalid).is_ok() {
            accepted.push(pointer);
        }
    }
    assert_eq!(accepted, Vec::<&str>::new());
}
