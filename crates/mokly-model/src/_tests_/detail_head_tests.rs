//! Both file readers use one compiled head schema for every screen member.

use serde_json::json;

use crate::detail_validation::schema_compilations;
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError, reader_fixtures};

#[test]
fn screen_family_compiles_one_schema_and_checks_every_members_props() {
    let mut file = reader_fixtures::detail("product/browse/home");
    let read = [readers::detail, readers::detail_lenient];
    let counts = read.map(|read| {
        let start = schema_compilations();
        let family = read(&file.to_string()).unwrap();
        let schemas: Vec<_> = family.entries().map(|entry| entry.prop_schema()).collect();
        assert!(family.prop_schema().is_some());
        assert_eq!(
            schemas,
            [family.prop_schema(); 2],
            "both members own the head schema"
        );
        schema_compilations() - start
    });
    assert_eq!(counts, [1, 1], "strict and lenient compilation counts");

    file["entries"][1]["props"] = json!({"unlisted":["string","Extra"]});
    for read in read {
        assert!(matches!(
            read(&file.to_string()),
            Err(ReadError::Contract {
                message: ContractViolation::PropsSchema,
                ..
            })
        ));
    }
}
