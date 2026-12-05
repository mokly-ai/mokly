//! Actual API and Postgres smoke; configured or CI databases are mandatory.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::path::Path;
use std::process::Command;

use mkc_test_pg::scratch_schema::ScratchSchema;
use mkc_test_support::server_start::pass_server_start_allowance;

use mkc_api::contract;

#[path = "support/python.rs"]
mod python;
mod support;

#[test]
fn running_api_completes_the_platform_lifecycle() {
    let Some(schema) = ScratchSchema::create("api_smoke") else {
        return;
    };
    let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../scripts/cloud/smoke_api.py");
    let mut command = Command::new("python3");
    command
        .arg(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/support/capture.py"))
        .arg(script)
        .arg(env!("CARGO_BIN_EXE_mkc-api"))
        .env("MKC_TEST_DATABASE_URL", schema.scoped_url());
    let output = pass_server_start_allowance(&mut command)
        .output()
        .expect("start API smoke script");
    let report = python::validate_output(&output);
    println!("{report}");
}
