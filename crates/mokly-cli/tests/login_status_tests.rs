//! Local status protects stored secrets and leaves the store untouched.

#![cfg(target_os = "linux")]

use std::fs;
use std::process::Command;

use serde_json::json;

#[test]
fn status_reads_the_receiver_origin_and_redacts_tokens_from_every_read_entry() {
    let config = tempfile::tempdir().unwrap();
    let mokly = config.path().join("mokly");
    fs::create_dir(&mokly).unwrap();
    let path = mokly.join("credentials.json");
    let contents = json!({
        "http://127.0.0.1:1": {
            "access_token": "access/private",
            "refresh_token": "refresh-secret",
            "expires_in": 3600,
            "scope": "publish access%2Fprivate",
            "account": "account refresh-secret other-secret",
            "login_expires_at": "2027-12-11T12:00:00Z",
        },
        "https://other.example.com": {
            "access_token": "other-secret",
            "refresh_token": "other-refresh",
            "expires_in": 3600,
            "scope": "publish",
        },
    })
    .to_string();
    fs::write(&path, &contents).unwrap();

    let output = Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(["login", "--status"])
        .env("XDG_CONFIG_HOME", config.path())
        .env("MOKLY_ENDPOINT", "http://127.0.0.1:1/plan?query=1")
        .env_remove("MOKLY_TOKEN")
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        concat!(
            "Receiver: http://127.0.0.1:1\n",
            "Scopes: publish [redacted]\n",
            "Account: account [redacted] [redacted]\n",
            "Expires: 2027-12-11T12:00:00Z\n",
        ),
    );
    assert!(output.stderr.is_empty());
    assert_eq!(fs::read_to_string(path).unwrap(), contents);
    assert!(!mokly.join("credentials.lock").exists());
}
