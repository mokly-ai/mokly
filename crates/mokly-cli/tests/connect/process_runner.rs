//! Prove that the real binary serves both embedded runner helpers and gives
//! `gh` the GitHub token of the turn through its wrapper.

use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};

use http::{Method, Request, Response, StatusCode};
use hyper::body::Incoming;
use hyper::service::service_fn;
use mokly_cli::connect::runner::gh_helper::NO_GITHUB_TOKEN;
use mokly_link::host::HostLink;
use runner_agents::CODEX_VERSION;
use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::turns::Agent;
use runner_core::protocol::wire::Count;
use serde_json::{Value, json};
use tokio::sync::mpsc;

use super::claude;
use super::http::{full, listen};
use super::runner_backend::{TURN_TOKEN, hello, open, ready, turn, turn_end, welcome};

const GITHUB_TOKEN: &str = "fixture-github-token";

/// Run one Claude turn that calls the real MCP and Git credential helpers, and
/// `gh` by name, while Connect keeps `run_folder`.
pub(super) async fn exercise_helpers(
    link: &dyn HostLink,
    checkout: &Path,
    expected_path: &OsStr,
    run_folder: &Path,
) {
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
    assert_eq!(
        hello
            .agents
            .iter()
            .find(|offer| offer.agent == Agent::Codex)
            .map(|offer| offer.version.as_str()),
        Some(CODEX_VERSION),
        "the child PATH must also let the runner offer Codex"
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
    let wrapper = assert_search_paths(&record, expected_path, run_folder);
    assert_gh(&record, &wrapper, run_folder);
    let mut requests = Vec::new();
    while let Ok((method, headers)) = received.try_recv() {
        let authorization = headers
            .get("authorization")
            .and_then(|value| value.to_str().ok())
            .map(str::to_owned);
        requests.push((method, authorization));
    }
    let request = (Method::POST, Some(format!("Bearer {TURN_TOKEN}")));
    assert_eq!(
        requests,
        [request.clone(), request],
        "Git and gh each ask the loopback gateway once with the turn token"
    );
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

/// Check that Claude finds the `gh` wrapper folder of the run folder first,
/// then the filtered search paths, and return the wrapper folder.
fn assert_search_paths(record: &Value, expected_path: &OsStr, run_folder: &Path) -> PathBuf {
    let search_paths = &record["search_paths"];
    assert_eq!(
        search_paths["LD_LIBRARY_PATH"],
        Value::Null,
        "Claude must inherit the filtered search paths"
    );
    let (wrapper, inherited) = search_paths["PATH"]
        .as_str()
        .unwrap()
        .split_once(':')
        .unwrap();
    assert_eq!(
        (Path::new(wrapper).parent(), inherited),
        (Some(run_folder), expected_path.to_str().unwrap()),
        "Claude must find the gh wrapper of the run folder first, then the filtered search paths"
    );
    PathBuf::from(wrapper)
}

/// Check what the real `gh` got through the wrapper, and that no file of the
/// run folder holds the GitHub token.
fn assert_gh(record: &Value, wrapper: &Path, run_folder: &Path) {
    let gh = &record["gh"];
    assert_eq!(
        (&gh["status"], &gh["stderr"]),
        (&json!(0), &json!("")),
        "{gh}"
    );
    let report: Value = serde_json::from_str(gh["output"].as_str().unwrap()).unwrap();
    assert_eq!(
        report,
        json!({
            "args": ["first argument", "it's \"second\""],
            "GH_TOKEN": GITHUB_TOKEN,
            "GITHUB_TOKEN": null,
            "GH_ENTERPRISE_TOKEN": NO_GITHUB_TOKEN,
            "GITHUB_ENTERPRISE_TOKEN": null,
        })
    );
    let files = regular_files(run_folder);
    assert!(files.contains(&wrapper.join("gh")), "{files:?}");
    let holding: Vec<_> = files
        .iter()
        .filter(|file| {
            fs::read(file)
                .unwrap()
                .windows(GITHUB_TOKEN.len())
                .any(|bytes| bytes == GITHUB_TOKEN.as_bytes())
        })
        .collect();
    assert_eq!(
        holding,
        Vec::<&PathBuf>::new(),
        "no file of the run folder may hold the GitHub token"
    );
}

/// List the regular files under `folder`, in its subfolders too.
fn regular_files(folder: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    for entry in fs::read_dir(folder).unwrap() {
        let entry = entry.unwrap();
        let kind = entry.file_type().unwrap();
        if kind.is_dir() {
            found.extend(regular_files(&entry.path()));
        } else if kind.is_file() {
            found.push(entry.path());
        }
    }
    found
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
