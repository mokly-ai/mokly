//! Initial preview plans use the real HTTP server and isolated Postgres schemas.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::env;
use std::path::Path;
use std::process::Command;

use mkc_api::contract;
use mkc_test_support::server_start::pass_server_start_allowance;

#[path = "support/python.rs"]
mod python;
mod support;

#[test]
fn running_api_assigns_preview_workspace_plans() {
    let database = env::var("MKC_TEST_DATABASE_URL")
        .unwrap_or_else(|_| "postgres://postgres:postgres@localhost/mkc_test".to_owned());
    let script =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../scripts/cloud/smoke_preview_plan.py");
    let mut command = Command::new("python3");
    command
        .arg(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/support/capture.py"))
        .arg(script)
        .arg(env!("CARGO_BIN_EXE_mkc-api"))
        .env("MKC_TEST_DATABASE_URL", database);
    let output = pass_server_start_allowance(&mut command)
        .output()
        .expect("start preview plan integration test");
    let report = python::validate_output(&output);
    println!("{report}");
}
