//! A Bun install runs while the base environment files are hidden, and every
//! result brings those files back.

use unimock::{MockFn, matching};

use crate::cache_types::StorageMock;
use crate::error::{Error, InternalError, Result};
use crate::install::bun_install_fixture::{
    at, bin, build, clock, denied, install, links, listing, moving, select,
};

#[test]
fn bun_installs_the_root_that_it_selects_while_the_base_environment_files_are_hidden() {
    build(
        &["app"],
        (
            listing!(
                "app",
                [
                    ".env",
                    ".ENV.Production",
                    ".mokly-hidden-env-0",
                    ".env.development",
                    ".envrc",
                    "package.json"
                ]
            ),
            moving!("app/.env", "app/.mokly-hidden-env-1", Ok(())),
            moving!("app/.ENV.Production", "app/.mokly-hidden-env-2", Ok(())),
            listing!("", [".env.local", "app"]),
            moving!(".env.local", ".mokly-hidden-env-0", Ok(())),
            select!("app", Ok(bin("link"))),
            install!("app", Ok(Vec::new())),
            moving!(".mokly-hidden-env-0", ".env.local", Ok(())),
            moving!("app/.mokly-hidden-env-2", "app/.ENV.Production", Ok(())),
            moving!("app/.mokly-hidden-env-1", "app/.env", Ok(())),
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
fn the_base_environment_files_come_back_when_bun_fails_or_stops() {
    type Failed = fn(&Result<()>) -> bool;
    let failures: [(fn() -> Error, Failed); 3] = [
        (
            || Error::InstallFailed { status: Some(1) },
            |result| matches!(result, Err(Error::InstallFailed { status: Some(1) })),
        ),
        (
            || Error::Cancelled,
            |result| matches!(result, Err(Error::Cancelled)),
        ),
        (
            || Error::InstallTimeout,
            |result| matches!(result, Err(Error::InstallTimeout)),
        ),
    ];
    for (failure, failed) in failures {
        let result = build(
            &["app"],
            (
                listing!("app", [".env"]),
                moving!("app/.env", "app/.mokly-hidden-env-0", Ok(())),
                listing!("", []),
                select!("app", Ok(bin("app"))),
                install!("app", Err(failure())),
                moving!("app/.mokly-hidden-env-0", "app/.env", Ok(())),
                clock!(),
                links!(),
            ),
        );
        assert!(failed(&result), "{result:?}");
    }
    let result = build(
        &["app"],
        (
            listing!("app", [".env"]),
            moving!("app/.env", "app/.mokly-hidden-env-0", Ok(())),
            listing!("", []),
            select!("app", Err(Error::InstallFailed { status: Some(1) })),
            moving!("app/.mokly-hidden-env-0", "app/.env", Ok(())),
            clock!(),
        ),
    );
    assert!(
        matches!(result, Err(Error::InstallFailed { status: Some(1) })),
        "{result:?}"
    );
}

#[test]
fn moved_files_come_back_when_hiding_fails_and_a_failed_return_fails_the_install() {
    let result = build(
        &["app"],
        (
            listing!("app", [".env", ".env.local"]),
            moving!("app/.env", "app/.mokly-hidden-env-0", Ok(())),
            moving!("app/.env.local", "app/.mokly-hidden-env-1", Err(denied())),
            moving!("app/.mokly-hidden-env-0", "app/.env", Ok(())),
        ),
    );
    assert!(
        matches!(result, Err(Error::Internal(InternalError::Io { .. }))),
        "{result:?}"
    );
    let result = build(
        &["app"],
        (
            listing!("app", [".env"]),
            moving!("app/.env", "app/.mokly-hidden-env-0", Ok(())),
            listing!("", []),
            select!("app", Ok(bin("app"))),
            install!("app", Ok(Vec::new())),
            moving!("app/.mokly-hidden-env-0", "app/.env", Err(denied())),
            clock!(),
            links!(),
        ),
    );
    assert!(
        matches!(result, Err(Error::Internal(InternalError::Io { .. }))),
        "{result:?}"
    );
}
