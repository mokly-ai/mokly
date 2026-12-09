//! Prove that the real binary serves both embedded runner helpers.

use std::ffi::OsStr;
use std::fs;
use std::path::Path;

use http::{Method, Request, Response, StatusCode};
use hyper::body::Incoming;
use hyper::service::service_fn;
use mokly_link::host::HostLink;
use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::turns::Agent;
use runner_core::protocol::wire::Count;
use serde_json::{Value, json};
use tokio::sync::mpsc;

use super::claude;
use super::http::{full, listen};
use super::runner_backend::{TURN_TOKEN, hello, open, ready, turn, turn_end, welcome};

const GITHUB_TOKEN: &str = "fixture-github-token";

/// Run one Claude turn that calls the real MCP and Git credential helpers.
pub(super) async fn exercise_helpers(link: &dyn HostLink, checkout: &Path, expected_path: &OsStr) {
    let (requests, mut received) = mpsc::unbounded_channel();
    let gateway = listen(service_fn(move |request: Request<Incoming>| {
        let requests = requests.clone();
        async move {
            match request.uri().path() {
                "/v1/git/credential" => {
                    requests
                        .send((request.method().clone(), request.headers().clone()))
                        .unwrap();
                    Ok(Response::builder()
                        .header("content-type", "application/json")
                        .body(full(json!({"token": GITHUB_TOKEN}).to_string()))
                        .unwrap())
                }
                "/v1/turn/revoke" => Ok(Response::builder()
                    .status(StatusCode::NO_CONTENT)
                    .body(full(""))
                    .unwrap()),
                _ => Ok(Response::builder()
                    .status(StatusCode::NOT_FOUND)
                    .body(full(""))
                    .unwrap()),
            }
        }
    }))
    .await;
    let base = format!("http://{}", gateway.address);
    let transport = open(link).await;
    let hello = hello(transport.as_ref()).await;
    assert!(
        hello
            .agents
            .iter()
            .any(|offer| offer.agent == Agent::Claude),
        "the child PATH must let Claude start"
    );
    welcome(transport.as_ref(), &hello, Count::ZERO).await;
    ready(transport.as_ref()).await;
    transport
        .send(&turn(
            "helper-thread",
            "helper-turn",
            &format!("{base}/v1/model/claude"),
            Some(&format!("{base}/v1/git/credential")),
        ))
        .await
        .unwrap();
    let (turn, state) = turn_end(transport.as_ref()).await;
    assert_eq!(turn.turn_id.as_str(), "helper-turn");
    assert_eq!(state, TurnEndState::Finished);

    let record = claude::record(checkout);
    assert_helpers(&record);
    assert_eq!(
        record.get("search_paths"),
        Some(&json!({
            "PATH": expected_path.to_str().unwrap(),
            "LD_LIBRARY_PATH": null,
        })),
        "Claude must inherit the filtered search paths"
    );
    let (method, headers) = received
        .try_recv()
        .expect("Git reached the loopback gateway");
    assert_eq!(method, Method::POST);
    assert_eq!(headers["authorization"], format!("Bearer {TURN_TOKEN}"));
    assert_fixed_origin(&record).await;
}

fn assert_helpers(record: &Value) {
    let environment = record["environment"].as_array().unwrap();
    assert!(!environment.contains(&json!("MOKLY_CONNECT_CODE")));
    assert!(!environment.contains(&json!("MOKLY_ENDPOINT")));
    let binary = fs::canonicalize(env!("CARGO_BIN_EXE_mokly")).unwrap();
    let binary = binary.to_str().unwrap();
    assert_eq!(
        record["mcp_helper"],
        json!({"command": binary, "args": ["connect", "--runner-helper", "mcp"]})
    );
    assert_eq!(record["tools"]["status"], 0, "{}", record["tools"]);
    let replies: Vec<Value> = record["tools"]["replies"]
        .as_array()
        .unwrap()
        .iter()
        .map(|reply| serde_json::from_str(reply.as_str().unwrap()).unwrap())
        .collect();
    assert_eq!(replies[0]["result"]["serverInfo"]["name"], "agent-runner");
    assert_eq!(replies[1]["result"]["tools"][0]["name"], "run_with_secrets");

    assert_eq!(
        record["git"]["settings"],
        json!([
            ["credential.https://github.com.helper", ""],
            [
                "credential.https://github.com.helper",
                format!(
                    "!'{}' 'connect' '--runner-helper' 'git-credential'",
                    binary.replace('\'', "'\\''")
                )
            ]
        ])
    );
    assert_eq!(record["git"]["status"], 0);
    assert_eq!(
        record["git"]["output"],
        format!(
            "protocol=https\nhost=github.com\nusername=x-access-token\npassword={GITHUB_TOKEN}\n"
        )
    );
}

async fn assert_fixed_origin(record: &Value) {
    let origin = record["mokly"]["env"]["MOKLY_SERVE_ORIGIN"]
        .as_str()
        .unwrap();
    let url = reqwest::Url::parse(origin).unwrap();
    assert_eq!((url.scheme(), url.host_str()), ("http", Some("127.0.0.1")));
    let client = reqwest::Client::builder().no_proxy().build().unwrap();
    let response = client.get(url.clone()).send().await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert!(!response.bytes().await.unwrap().is_empty());
    let rejected = client
        .get(url)
        .header("host", "rebinding.example:1234")
        .send()
        .await
        .unwrap();
    assert_eq!(rejected.status(), StatusCode::FORBIDDEN);
}
