//! Desktop origin and cookie policy through the actual API binary and Postgres.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::path::Path;
use std::process::Command;

use mkc_test_pg::scratch_schema::ScratchSchema;
use mkc_test_support::server_start::pass_server_start_allowance;

#[test]
fn api_limits_cors_credentials_to_the_app_and_always_sets_lax_cookies() {
    let Some(schema) = ScratchSchema::create("desktop_origins") else {
        return;
    };
    let script =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../scripts/cloud/smoke_desktop_origins.py");
    let mut command = Command::new("python3");
    command
        .arg(script)
        .arg(env!("CARGO_BIN_EXE_mkc-api"))
        .env("MKC_TEST_DATABASE_URL", schema.scoped_url());
    let output = pass_server_start_allowance(&mut command).output().unwrap();
    let report = format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    println!("{report}");
    assert!(output.status.success(), "{report}");
}
