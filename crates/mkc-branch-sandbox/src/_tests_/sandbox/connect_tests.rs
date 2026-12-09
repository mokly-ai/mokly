//! The detached start of `mokly connect` through the launcher.

use sandbox_interface::ProcessStreamOutcome;
use uuid::Uuid;

use crate::connect::LAUNCHER;
use crate::provider::BranchSandboxProvider;
use crate::request::{ConnectCode, ConnectRequest};

use super::support::{
    CODE, Harness, Reply, ended, exit, gone, process, provider, provider_ref, unavailable, variant,
};

const ENDPOINT: &str = "https://api.mokly.test/v1/connect/exchange";

fn request() -> ConnectRequest {
    ConnectRequest {
        record_id: Uuid::from_u128(1),
        config_path: "apps/web/mokly.config.json".into(),
        endpoint: ENDPOINT.into(),
        code: ConnectCode::new(CODE),
    }
}

#[tokio::test]
async fn connect_starts_from_the_home_folder_with_the_code_only_in_its_environment() {
    let (harness, backend) = Harness::processes(vec![exit(0)]);
    provider(backend)
        .start_connect(provider_ref(), request())
        .await
        .unwrap();
    let args = [
        "--input-type=module",
        "--eval",
        LAUNCHER,
        "--",
        "/home/user/.mokly",
        "/home/user",
        "/usr/local/bin:/usr/bin:/bin",
        "/usr/local/bin/mokly",
        "connect",
        "--name",
        "00000000-0000-0000-0000-000000000001",
        "--config",
        "/workspace/repo/apps/web/mokly.config.json",
    ];
    let envs = [("MOKLY_CONNECT_CODE", CODE), ("MOKLY_ENDPOINT", ENDPOINT)];
    let expected = process("/usr/local/bin/node", &args, "/home/user", &envs, 120);
    assert_eq!(harness.calls(), [expected]);
    assert!(!format!("{:?}", request()).contains(CODE));
}

#[tokio::test]
async fn a_launcher_failure_is_typed_by_whether_connect_can_have_started() {
    let cases = [
        ("exit", exit(1), "connect-failed"),
        ("gone", Reply::Error(gone()), "gone"),
        ("unavailable", Reply::Error(unavailable()), "unavailable"),
        (
            "late",
            ended(ProcessStreamOutcome::DeadlineExpired),
            "unavailable",
        ),
    ];
    for (name, reply, expected) in cases {
        let (_, backend) = Harness::processes(vec![reply]);
        let result = provider(backend)
            .start_connect(provider_ref(), request())
            .await;
        assert_eq!(
            result.map_err(|error| variant(&error)),
            Err(expected),
            "{name}"
        );
    }
}
