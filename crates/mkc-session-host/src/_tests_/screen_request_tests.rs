//! Origin-form screen targets always have a path.

#![allow(clippy::unwrap_used)]

use http::Request;

use super::ScreenRequest;
use crate::test_support::empty_body;

#[test]
fn absolute_screen_target_with_only_a_query_uses_the_root_path() {
    let request = Request::get("http://api.test?render=%2b+%25")
        .body(empty_body())
        .unwrap();
    let screen = ScreenRequest::new(request).unwrap();
    assert_eq!(screen.path_and_query().as_str(), "/?render=%2b+%25");
}
