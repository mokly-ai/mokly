//! The names that an alias key and an alias target can hold.

use serde_json::{Value, json};

use crate::config_validation::{CONFIG_SCHEMA, parse};

#[test]
fn aliases_accept_names_with_npm_punctuation_and_reject_paths() {
    let schema: Value = serde_json::from_str(CONFIG_SCHEMA).unwrap();
    let validator = jsonschema::validator_for(&schema).unwrap();
    for (name, accepted) in [
        ("@acme/-theme", true),
        ("@acme/-theme/button", true),
        ("@acme~/ui", true),
        ("@acme~/ui/button", true),
        ("theme(", true),
        ("theme(/button", true),
        ("./ui", false),
        ("/ui", false),
        (".ui", false),
    ] {
        for aliases in [json!({name: "ui"}), json!({"ui": name})] {
            let value = json!({"moduleResolution": {"aliases": aliases}});
            let parsed = parse(&value.to_string(), "mokly.config.json");
            assert_eq!(validator.is_valid(&value), accepted, "schema: {value}");
            assert_eq!(parsed.is_ok(), accepted, "core: {value}");
        }
    }
}
