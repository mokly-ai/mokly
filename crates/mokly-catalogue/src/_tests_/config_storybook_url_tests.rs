//! The Storybook URL is an optional HTTP or HTTPS address without credentials.

use serde_json::json;

use crate::config_validation::parse;
use crate::diagnostic::Code;
use crate::error::CatalogueError;

#[test]
fn rejects_storybook_urls_with_the_authored_value_and_field() {
    for url in [
        json!(""),
        json!("/storybook"),
        json!("//example.com"),
        json!("https:example.com"),
        json!("https://"),
        json!("https://example.com:bad"),
        json!("ftp://example.com"),
        json!("javascript:alert(1)"),
        json!("http://me:secret@example.com"),
        json!("http://@example.com"),
        json!("https://example.com/storybook?q=1"),
        json!("https://example.com?"),
        json!("https://example.com/storybook#story"),
        json!("https://example.com#"),
        json!(42),
        json!(null),
    ] {
        let storybook = json!({"config":".storybook","url":url});
        for (value, setting) in [
            (
                json!({"roots":[{"dir":"specs"},{"dir":"library"}],"storybook":storybook}),
                "storybook.url",
            ),
            (
                json!({"parts":[{},{"roots":[{"dir":"library"}],"storybook":storybook}]}),
                "parts[1].storybook.url",
            ),
        ] {
            let CatalogueError::Config(issue) =
                parse(&value.to_string(), "mokly.config.json").unwrap_err()
            else {
                panic!("expected config-invalid for {value}");
            };
            assert_eq!(issue.code, Code::ConfigInvalid);
            assert!(
                issue.message.starts_with(&format!("{setting}: ")),
                "{value}: {}",
                issue.message
            );
            assert!(
                issue.message.contains(&url.to_string()),
                "{}",
                issue.message
            );
        }
    }
}

#[test]
fn accepts_http_and_https_storybook_urls() {
    for url in [
        "http://localhost:6006",
        "https://example.com",
        "https://example.com/storybook/",
        "HTTPS://[::1]:443/a%20b/@scope",
    ] {
        let value = json!({"roots":[{}],"storybook":{"config":".storybook","url":url}});
        assert!(
            parse(&value.to_string(), "mokly.config.json").is_ok(),
            "{url}"
        );
    }
}
