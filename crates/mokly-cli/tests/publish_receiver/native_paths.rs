//! Publish with folders whose names are not UTF-8.

use std::ffi::OsStr;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::slice;

use serde_json::json;

use super::fixture::{Fixture, assert_failure};
use super::server::{Receiver, Route, target};

fn entries(folder: &Path) -> Vec<PathBuf> {
    let mut entries: Vec<_> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    entries.sort();
    entries
}

#[tokio::test]
async fn the_build_stays_in_the_private_folder_of_a_temporary_folder_that_is_not_utf8() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route::default()).await;
    let parent = tempfile::tempdir().unwrap();
    let temporary = parent.path().join(OsStr::from_bytes(b"tmp-\xff"));
    fs::create_dir(&temporary).unwrap();
    let output = fixture
        .publish(&format!("{}/plan/first", receiver.origin))
        .env("MOKLY_TOKEN", "environment-key")
        .env("TMPDIR", &temporary)
        .output()
        .await
        .unwrap();
    assert_failure(&output, "upload-failed");
    let stdout = String::from_utf8(output.stdout).unwrap();
    assert!(stdout.contains("/tmp-\\xFF/mokly-publish-"), "{stdout}");
    assert_eq!(entries(parent.path()), slice::from_ref(&temporary));
    let [private] = &entries(&temporary)[..] else {
        panic!("expected one private folder");
    };
    let mode = fs::metadata(private).unwrap().permissions().mode();
    assert_eq!(mode & 0o777, 0o700);
    assert!(private.join("site/mokly-upload.json").is_file());
}

#[tokio::test]
async fn the_config_option_names_a_checkout_folder_that_is_not_utf8() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        targets: vec![target("first/shop", "/plan/first")],
        complete: Some(json!({})),
        ..Route::default()
    })
    .await;
    let parent = tempfile::tempdir().unwrap();
    let checkout = parent.path().join(OsStr::from_bytes(b"checkout-\xff"));
    fs::rename(fixture.root(), &checkout).unwrap();
    let output = fixture
        .publish(&receiver.origin)
        .current_dir(&checkout)
        .env("MOKLY_TOKEN", "environment-key")
        .arg("--config")
        .arg(checkout.join("tools/mokly.config.json"))
        .output()
        .await
        .unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{stderr}");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 3);
    requests[0].assert_lookup("environment-key");
    assert_eq!(requests[1].target, "/plan/first");
    assert_eq!(requests[2].target, "/complete");
}
