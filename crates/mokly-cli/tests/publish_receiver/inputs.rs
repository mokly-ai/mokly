//! Inputs that the upload metadata cannot hold, through the native command.

use serde_json::json;

use super::fixture::{Fixture, assert_failure};
use super::server::{Receiver, Route};

#[tokio::test]
async fn a_rejected_config_path_is_named_before_the_lookup_and_the_render() {
    let fixture = Fixture::new();
    fixture.commit_config("tools/my:config.json", "{}");
    let receiver = Receiver::start(Route::default()).await;
    for endpoint in [
        receiver.origin.clone(),
        format!("{}/plan/first", receiver.origin),
    ] {
        let output = fixture
            .publish(&endpoint)
            .env("MOKLY_TOKEN", "environment-key")
            .args(["--config", "../my:config.json"])
            .output()
            .await
            .unwrap();
        assert_failure(&output, "export-invalid");
        assert_eq!(
            String::from_utf8_lossy(&output.stderr),
            "[mokly/export-invalid] The configuration path has a colon: tools/my:config.json. Rename that file or folder, then publish again.\n"
        );
        assert!(!String::from_utf8_lossy(&output.stdout).contains("Rendering"));
    }
    assert_eq!(receiver.requests().len(), 0);
}

#[tokio::test]
async fn a_long_base_ref_is_named_only_when_the_metadata_holds_it() {
    let base = format!("{}/{}", "p".repeat(200), "q".repeat(60));
    for (base_config, published) in [(r#"{"repoRoot":".."}"#, false), ("{", true)] {
        let fixture = Fixture::new();
        fixture.commit_config("tools/mokly.config.json", base_config);
        fixture.branch(&base);
        fixture.commit_config("tools/mokly.config.json", r#"{ "repoRoot": ".." }"#);
        let receiver = Receiver::start(Route {
            complete: Some(json!({})),
            ..Route::default()
        })
        .await;
        let output = fixture
            .command_with(&["--base", &base])
            .env("MOKLY_ENDPOINT", format!("{}/plan/first", receiver.origin))
            .env("MOKLY_TOKEN", "environment-key")
            .output()
            .await
            .unwrap();
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert_eq!(output.status.success(), published, "{stderr}");
        if published {
            assert!(stderr.contains("[mokly/config-invalid]"), "{stderr}");
        } else {
            assert_eq!(
                stderr,
                format!(
                    "[mokly/export-invalid] The base ref has more than 255 bytes: {base}. Set --base or review.base to another ref or to a commit.\n"
                )
            );
        }
        assert_eq!(receiver.requests().len(), if published { 2 } else { 0 });
    }
}
