//! A title key that is not Unicode is an invalid key, through the real process environment.

#![cfg(unix)]
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::env;
use std::ffi::OsString;
use std::os::unix::ffi::OsStringExt;
use std::process::Command;
use std::sync::Arc;

use mkc_config::settings::{Environment, ProcessEnvironment};
use mkc_config::title_key::{TitleKey, read_title_key};

#[test]
fn a_non_unicode_title_key_is_invalid() {
    let output = Command::new(env::current_exe().unwrap())
        .args(["--exact", "raw_title_key_child", "--nocapture"])
        .env_clear()
        .env("MKC_TITLE_KEY_ENV_TEST", "1")
        .env("MKC_TITLE_KEY", OsString::from_vec(vec![0xff]))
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
fn raw_title_key_child() {
    if env::var("MKC_TITLE_KEY_ENV_TEST").as_deref() != Ok("1") {
        return;
    }
    let environment: Arc<dyn Environment> = Arc::new(ProcessEnvironment);
    assert!(matches!(
        read_title_key(environment.as_ref()),
        TitleKey::Invalid
    ));
}
