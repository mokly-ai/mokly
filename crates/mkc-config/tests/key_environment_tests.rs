//! A title key or a Mokly key that is not Unicode is an invalid key, through
//! the real process environment.

#![cfg(unix)]
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::env;
use std::ffi::OsString;
use std::os::unix::ffi::OsStringExt;
use std::process::Command;
use std::sync::Arc;

use mkc_config::mokly_keys::{MoklyKey, read_mokly_key};
use mkc_config::settings::{Environment, ProcessEnvironment};
use mkc_config::title_key::{TitleKey, read_title_key};

#[test]
fn non_unicode_title_and_mokly_keys_are_invalid() {
    let output = Command::new(env::current_exe().unwrap())
        .args(["--exact", "raw_keys_child", "--nocapture"])
        .env_clear()
        .env("MKC_KEY_ENV_TEST", "1")
        .env("MKC_TITLE_KEY", OsString::from_vec(vec![0xff]))
        .env("MKC_ANTHROPIC_API_KEY", OsString::from_vec(vec![0xff]))
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn raw_keys_child() {
    if env::var("MKC_KEY_ENV_TEST").as_deref() != Ok("1") {
        return;
    }
    let environment: Arc<dyn Environment> = Arc::new(ProcessEnvironment);
    assert!(matches!(
        read_title_key(environment.as_ref()),
        TitleKey::Invalid
    ));
    assert!(matches!(
        read_mokly_key(environment.as_ref()),
        MoklyKey::Invalid
    ));
}
