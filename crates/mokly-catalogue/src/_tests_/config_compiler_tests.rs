//! Authored compiler settings and their serialization.

use serde_json::json;

use crate::config_validation::parse;
use crate::diagnostic::Code;
use crate::error::CatalogueError;

#[test]
fn compiler_accepts_names_and_options() {
    for value in [
        json!("vite"),
        json!("mokly"),
        json!({"name": "vite"}),
        json!({"name": "vite", "config": "mokly.vite.config.ts"}),
    ] {
        let text = json!({"compiler": value}).to_string();
        let config = parse(&text, "mokly.config.json");
        assert!(config.is_ok(), "{text}: {config:?}");
        assert_eq!(
            serde_json::to_value(config.unwrap().compiler.unwrap()).unwrap(),
            value
        );
    }
}

#[test]
fn compiler_options_reject_unknown_fields() {
    let error = parse(
        r#"{"compiler":{"name":"vite","extra":true}}"#,
        "mokly.config.json",
    )
    .unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(issue.message, "unknown configuration field: extra");
}

#[test]
fn mokly_compiler_preserves_existing_configuration_key_bytes() {
    let original = r#"{"$schema":null,"roots":null,"parts":null,"repoRoot":null,"colorSchemes":["light"],"renderer":null,"postcss":null,"moduleResolution":null,"stylesheets":null,"review":null,"watch":null}"#;
    for text in [
        "{}",
        r#"{"compiler":"mokly"}"#,
        r#"{"compiler":{"name":"mokly"}}"#,
    ] {
        let config = parse(text, "mokly.config.json").unwrap();
        assert_eq!(serde_json::to_string(&config).unwrap(), original);
    }
}

#[test]
fn top_level_vite_is_unknown() {
    let error = parse(r#"{"vite":true}"#, "mokly.config.json").unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(issue.message, "unknown configuration field: vite");
}

#[test]
fn mokly_compiler_rejects_config() {
    let error = parse(
        r#"{"compiler":{"name":"mokly","config":"vite.config.ts"}}"#,
        "mokly.config.json",
    )
    .unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(issue.code, Code::ConfigInvalid);
    assert_eq!(
        issue.message,
        "compiler.config: the mokly compiler does not accept config"
    );
}
