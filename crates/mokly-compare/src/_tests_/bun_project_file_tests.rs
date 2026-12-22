//! Bun opens `bunfig.toml` and `.npmrc` of its root by name. Each must open
//! with the bytes that Mokly checked, or not at all when Mokly checked none,
//! before the first Bun command runs.

use mokly_git::identity::RepoPath;
use unimock::{MockFn, matching};

use crate::cache_types::StorageMock;
use crate::error::Error;
use crate::inputs::Inputs;
use crate::install::bun_install_fixture::{
    at, bin, build_from, clock, install, links, listing, select,
};

/// Base inputs that hold `files`.
fn checked(files: &[(&str, &[u8])]) -> Inputs {
    let mut inputs = Inputs::default();
    for (path, bytes) in files {
        inputs
            .files
            .insert(RepoPath::parse(path).unwrap(), bytes.to_vec());
    }
    inputs
}

#[test]
fn a_project_file_that_opens_without_a_checked_input_keeps_the_fallback() {
    // A tracked `App/BunFig.toml` opens as `app/bunfig.toml` on a file system
    // that ignores letter case, so Bun would read a scanner that no check read.
    let error = build_from(
        &["app"],
        Inputs::default(),
        StorageMock::read
            .next_call(matching!((path) if *path == at("app/bunfig.toml")))
            .returns(Ok(Some(b"[install.security]\nscanner = \"x\"\n".to_vec()))),
    )
    .unwrap_err();
    assert!(
        matches!(&error, Error::InvalidInput { path } if path == "app/bunfig.toml"),
        "{error:?}"
    );
}

#[test]
fn a_project_file_whose_bytes_differ_from_the_checked_input_keeps_the_fallback() {
    let error = build_from(
        &[""],
        checked(&[(".npmrc", b"registry=https://checked.example/\n")]),
        (
            StorageMock::read
                .next_call(matching!((path) if *path == at("bunfig.toml")))
                .returns(Ok(None)),
            StorageMock::read
                .next_call(matching!((path) if *path == at(".npmrc")))
                .returns(Ok(Some(b"registry=https://other.example/\n".to_vec()))),
        ),
    )
    .unwrap_err();
    assert!(
        matches!(&error, Error::InvalidInput { path } if path == ".npmrc"),
        "{error:?}"
    );
}

#[test]
fn project_files_that_open_with_their_checked_bytes_install() {
    let config: &[u8] = b"[install]\nexact = true\n";
    build_from(
        &["app"],
        checked(&[("app/bunfig.toml", config)]),
        (
            StorageMock::read
                .next_call(matching!((path) if *path == at("app/bunfig.toml")))
                .returns(Ok(Some(config.to_vec()))),
            StorageMock::read
                .next_call(matching!((path) if *path == at("app/.npmrc")))
                .returns(Ok(None)),
            listing!("app", []),
            listing!("", []),
            select!("app", Ok(bin("app"))),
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
