//! The switches of a browser in the sandbox of Chromium and of a browser
//! without it.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::ffi::OsString;
use std::path::Path;

use url::Url;

use super::{Sandbox, arguments};

/// The arguments that turn the sandbox off or that route the requests.
fn sandbox_switches(arguments: Vec<OsString>) -> Vec<String> {
    arguments
        .into_iter()
        .map(|argument| argument.into_string().unwrap())
        .filter(|argument| argument == "--no-sandbox" || argument.starts_with("--proxy-"))
        .collect()
}

#[test]
fn a_browser_without_the_sandbox_sends_each_request_but_those_of_its_document_origin_to_a_dead_proxy()
 {
    for (document, bypass) in [
        (
            "http://127.0.0.1:4173/static/page/index.html",
            "--proxy-bypass-list=<-loopback>;http://127.0.0.1:4173",
        ),
        (
            "http://localhost/static/page/index.html",
            "--proxy-bypass-list=<-loopback>;http://localhost:80",
        ),
        (
            "http://[::1]:4173/static/page/index.html",
            "--proxy-bypass-list=<-loopback>;http://[::1]:4173",
        ),
    ] {
        let url = Url::parse(document).unwrap();
        assert_eq!(
            sandbox_switches(arguments(Path::new("/tmp/profile"), Sandbox::Off, &url)),
            ["--no-sandbox", "--proxy-server=http://127.0.0.1:0", bypass],
            "{document}"
        );
    }
}

#[test]
fn a_browser_in_the_sandbox_gets_no_proxy() {
    let url = Url::parse("http://127.0.0.1:4173/static/page/index.html").unwrap();
    assert_eq!(
        sandbox_switches(arguments(Path::new("/tmp/profile"), Sandbox::On, &url)),
        Vec::<String>::new()
    );
}
