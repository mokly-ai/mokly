//! A Bun install runs only in the root that Bun selects. A root that Bun
//! moves to another Bun root that installs as itself starts no install, and
//! any other root keeps the fallback tier at once.

use unimock::{MockFn, matching};

use crate::cache_types::StorageMock;
use crate::error::Error;
use crate::install::bun_install_fixture::{
    at, bin, build, clock, install, line, links, listing, select,
};

#[test]
fn a_bun_root_that_bun_moves_to_another_selected_bun_root_starts_no_install() {
    build(
        &["", "app"],
        (
            listing!("", []),
            select!("", Ok(bin(""))),
            install!("", Ok(Vec::new())),
            listing!("app", []),
            listing!("", []),
            select!("app", Ok(bin(""))),
            StorageMock::remove
                .next_call(matching!((path) if *path == at(".bun-cache")))
                .returns(Ok(())),
            StorageMock::remove
                .next_call(matching!((path) if *path == at("app/.bun-cache")))
                .returns(Ok(())),
            clock!(),
            links!(),
        ),
    )
    .unwrap();
}

#[test]
fn a_root_line_with_a_windows_line_end_installs_that_root() {
    let mut output = bin("app");
    output.insert(output.len() - 1, b'\r');
    build(
        &["app"],
        (
            listing!("app", []),
            listing!("", []),
            select!("app", Ok(output)),
            install!("app", Ok(Vec::new())),
            StorageMock::remove
                .next_call(matching!((path) if *path == at("app/.bun-cache")))
                .returns(Ok(())),
            clock!(),
            links!(),
        ),
    )
    .unwrap();
}

#[test]
fn another_root_or_output_that_names_no_root_keeps_the_fallback() {
    for output in [bin(""), bin("missing")] {
        let result = build(
            &["app", "web"],
            (
                listing!("app", []),
                listing!("", []),
                select!("app", Ok(output.clone())),
                clock!(),
                links!(),
            ),
        );
        assert!(
            matches!(result, Err(Error::UnsupportedManager)),
            "{}: {result:?}",
            String::from_utf8_lossy(&output)
        );
    }
    for output in [
        Vec::new(),
        [bin("app"), bin("app")].concat(),
        b"app/node_modules/.bin\n".to_vec(),
        line(at("app/node_modules/bin")),
        line(at("app/lib/.bin")),
    ] {
        let result = build(
            &["app"],
            (
                listing!("app", []),
                listing!("", []),
                select!("app", Ok(output.clone())),
                clock!(),
            ),
        );
        assert!(
            matches!(result, Err(Error::UnsupportedManager)),
            "{}: {result:?}",
            String::from_utf8_lossy(&output)
        );
    }
}

#[test]
fn a_bun_root_that_relies_on_a_root_without_its_own_install_keeps_the_fallback() {
    let result = build(
        &["", "a/b", "a"],
        (
            listing!("", []),
            select!("", Ok(bin(""))),
            install!("", Ok(Vec::new())),
            listing!("a/b", []),
            listing!("a", []),
            listing!("", []),
            select!("a/b", Ok(bin("a"))),
            listing!("a", []),
            listing!("", []),
            select!("a", Ok(bin(""))),
            clock!(),
            links!(),
        ),
    );
    assert!(
        matches!(result, Err(Error::UnsupportedManager)),
        "{result:?}"
    );
}
