//! Redirect normalization before a Location field reaches the browser.

#![allow(clippy::unwrap_used)]

use url::Url;

use super::local_location;

#[test]
fn redirect_origin_check_applies_after_newline_normalization() {
    let base = Url::parse("https://s-branch.example/nested/").unwrap();
    assert_eq!(local_location("/\n/other.example/", &base), None);
}
