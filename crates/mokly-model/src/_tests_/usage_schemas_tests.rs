//! Repeated instances share one compiled schema in each publication.

use super::UsageSchemas;
use crate::readers::reader_fixtures::current_details;
use crate::{readers, wire_decode};

#[test]
fn one_schema_compilation_serves_all_instances_and_invalid_props_still_fail() {
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let component = index.components[0].fields();
    let details = current_details();
    let props =
        wire_decode::decode(details[&component.entry.path].props.as_ref().unwrap()).unwrap();
    for instances in [8, 32] {
        let mut schemas = UsageSchemas::new(&index.components, &details);
        assert_eq!(schemas.compilations, 0);
        for _ in 0..instances {
            schemas.validate(&component.entry.path, &props).unwrap();
        }
        assert_eq!(schemas.compilations, 1);
        let invalid = serde_json::from_value(serde_json::json!({"label":42})).unwrap();
        assert!(schemas.validate(&component.entry.path, &invalid).is_err());
        assert_eq!(schemas.compilations, 1);
    }
}
