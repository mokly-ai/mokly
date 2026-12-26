//! Configured package roots resolve from the configuration directory.

use crate::configuration::{configuration_directory, configured_package_roots};

#[test]
fn configuration_directory_is_empty_at_the_repository_root() {
    assert_eq!(configuration_directory("mokly.config.json"), "");
    assert_eq!(
        configuration_directory("apps/site/mokly.config.json"),
        "apps/site"
    );
}

#[test]
fn package_roots_join_the_configuration_directory_in_authored_order() {
    let bytes = br#"{
        "roots": [{ "dir": "specs" }],
        "moduleResolution": { "packageRoots": ["../../ts", ".", "./ui/", "../site/./x/.."] }
    }"#;
    assert_eq!(
        configured_package_roots("apps/site/mokly.config.json", bytes),
        ["ts", "apps/site", "apps/site/ui", "apps/site"]
    );
    assert_eq!(
        configured_package_roots(
            "mokly.config.json",
            br#"{"moduleResolution":{"packageRoots":["ts"]}}"#
        ),
        ["ts"]
    );
}

#[test]
fn a_repeated_key_keeps_its_last_value() {
    for (bytes, expected) in [
        (
            &br#"{"moduleResolution":{"packageRoots":["x"],"packageRoots":["y"]}}"#[..],
            &["y"][..],
        ),
        (
            br#"{"moduleResolution":{"packageRoots":["x"]},"moduleResolution":{"packageRoots":["y"]}}"#,
            &["y"],
        ),
        (
            br#"{"moduleResolution":{"packageRoots":["x"]},"moduleResolution":{}}"#,
            &[],
        ),
    ] {
        assert_eq!(
            configured_package_roots("mokly.config.json", bytes),
            expected,
            "{}",
            String::from_utf8_lossy(bytes)
        );
    }
}

#[test]
fn roots_outside_the_repository_and_unreadable_bytes_select_nothing() {
    let bytes = br#"{"moduleResolution":{"packageRoots":["..", "/abs", "../app/../.."]}}"#;
    assert!(configured_package_roots("mokly.config.json", bytes).is_empty());
    assert_eq!(
        configured_package_roots("app/mokly.config.json", bytes),
        [""]
    );
    for bytes in [
        &b"not json"[..],
        b"[]",
        b"{}",
        br#"{"moduleResolution":{}}"#,
    ] {
        assert!(configured_package_roots("mokly.config.json", bytes).is_empty());
    }
}
