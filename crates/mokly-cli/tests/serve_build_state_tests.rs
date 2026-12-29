//! A real watched Serve reports its rebuilds and failed renders at its build
//! state route and through MCP, with the same error lines that it prints.

#![cfg(unix)]

#[path = "process_support/cache.rs"]
mod cache;
#[path = "mcp_command/process.rs"]
mod mcp_command;
#[path = "serve_build_state/mcp_tests.rs"]
mod mcp_tests;

use std::fs;
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use rustix::process::{Pid, Signal, kill_process};
use serde_json::{Value, json};
use tempfile::{NamedTempFile, TempDir};
use tokio::io::{AsyncBufReadExt, BufReader, Lines};
use tokio::process::{Child, ChildStderr, Command};

use cache::Cache;

const STATE: &str = "/mokly-viewer/build.json";
const HOME: &str = "specs/home.screen.html";
const BROKEN_VIEW: [(&str, &str); 1] = [(
    "specs/broken.screen.html",
    "---\ntitle: Broken\n---\n<a href=\"#missing\">Missing</a>",
)];

struct Serve {
    child: Child,
    url: String,
    /// One client for every read, so that a wait reuses its connection and its local port.
    client: reqwest::Client,
    errors: Lines<BufReader<ChildStderr>>,
    root: TempDir,
    _cache: Cache,
}

/// Put the complete file in place with one rename, so that the watcher sees one change.
fn write(root: &Path, path: &str, text: &str) {
    let path = root.join(path);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    let staged = NamedTempFile::new().unwrap();
    fs::write(staged.path(), text).unwrap();
    staged.persist(path).unwrap();
}

/// Start watched Serve with the JSON reporter, as `mokly connect` runs it.
async fn start(config: &str, other_screens: &[(&str, &str)]) -> Serve {
    let root = TempDir::new().unwrap();
    write(root.path(), "mokly.config.json", config);
    write(root.path(), HOME, "---\ntitle: Home\n---\n<h1>First</h1>");
    for (path, text) in other_screens {
        write(root.path(), path, text);
    }
    write(
        root.path(),
        "viewer/browser.manifest.json",
        r#"{"schemaVersion":1,"modules":["shell.js","frame-probe.js"]}"#,
    );
    for path in [
        "viewer/browser/shell.js",
        "viewer/browser/frame-probe.js",
        "viewer/shell.css",
        "viewer/assets/fonts/Geist-Variable.woff2",
        "viewer/assets/fonts/GeistMono-Variable.woff2",
        "viewer/assets/brand.svg",
    ] {
        write(root.path(), path, "");
    }
    let cache = Cache::new();
    let mut child = Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(["serve", "--port", "0"])
        .current_dir(root.path())
        .envs(cache.environment())
        .env("MOKLY_OUTPUT", "json")
        .env("PATH", "")
        .env("MOKLY_VIEWER_DIST", root.path().join("viewer"))
        .env_remove("MOKLY_SIDECARS")
        .env_remove("MOKLY_LIFELINE")
        .env_remove("CI")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    let mut output = BufReader::new(child.stdout.take().unwrap()).lines();
    let line = tokio::time::timeout(Duration::from_secs(15), output.next_line())
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    let listening: Value = serde_json::from_str(&line).unwrap();
    assert_eq!(listening["state"], "listening", "{line}");
    Serve {
        url: listening["url"].as_str().unwrap().to_owned(),
        client: reqwest::Client::builder().no_proxy().build().unwrap(),
        errors: BufReader::new(child.stderr.take().unwrap()).lines(),
        child,
        root,
        _cache: cache,
    }
}

async fn get(serve: &Serve, path: &str) -> String {
    let request = serve.client.get(format!("{}{path}", serve.url));
    let response = request.send().await.unwrap();
    assert_eq!(response.status(), 200, "{path}");
    response.text().await.unwrap()
}

/// Read the build state until `done` holds for it.
async fn until(serve: &Serve, done: impl Fn(&Value) -> bool) -> Value {
    tokio::time::timeout(Duration::from_secs(30), async {
        loop {
            let state: Value = serde_json::from_str(&get(serve, STATE).await).unwrap();
            if done(&state) {
                return state;
            }
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap()
}

/// The index after the publications that follow a settled build state: the usage of
/// the rendered views, then the Changes status, which comes last.
async fn published(serve: &Serve) -> String {
    tokio::time::timeout(Duration::from_secs(30), async {
        loop {
            let text = get(serve, "/mokly-viewer/index.json").await;
            let index: Value = serde_json::from_str(&text).unwrap();
            if !matches!(
                index["changesStatus"].as_str(),
                Some("pending" | "preparing")
            ) {
                return text;
            }
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap()
}

/// No rebuild waits or runs, and no view waits for its first render.
fn settled(state: &Value, rebuild: Value) -> bool {
    state["rebuild"] == rebuild && state["pendingViews"] == json!([])
}

/// The next `count` error lines that Serve prints with `marker`.
async fn printed(serve: &mut Serve, marker: &str, count: usize) -> Vec<String> {
    let mut lines = Vec::new();
    tokio::time::timeout(Duration::from_secs(30), async {
        while lines.len() < count {
            let line = serve.errors.next_line().await.unwrap().unwrap();
            if line.starts_with("[mokly/") && line.contains(marker) {
                lines.push(line);
            }
        }
    })
    .await
    .unwrap();
    lines
}

/// The errors of a failed view or rebuild, as their printed lines.
fn texts(diagnostics: &Value) -> Vec<String> {
    diagnostics
        .as_array()
        .unwrap()
        .iter()
        .map(|diagnostic| {
            assert_eq!(diagnostic["code"], "build-invalid");
            diagnostic["text"].as_str().unwrap().to_owned()
        })
        .collect()
}

async fn stop(mut serve: Serve) {
    let pid = Pid::from_raw(i32::try_from(serve.child.id().unwrap()).unwrap()).unwrap();
    kill_process(pid, Signal::TERM).unwrap();
    let status = tokio::time::timeout(Duration::from_secs(15), serve.child.wait())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(status.code(), Some(0));
}

#[tokio::test]
async fn the_build_state_follows_rebuilds_and_keeps_failed_renders() {
    let mut serve = start("{}", &BROKEN_VIEW).await;
    let first = until(&serve, |state| settled(state, Value::Null)).await;
    assert_eq!(first["schemaVersion"], 1);
    assert!(first.get("failedRebuild").is_none());
    let broken = |state: &Value| {
        state["failedViews"]
            .as_array()
            .unwrap()
            .iter()
            .map(|view| {
                (
                    view["path"].clone(),
                    view["viewport"].clone(),
                    view["colorScheme"].clone(),
                )
            })
            .collect::<Vec<_>>()
    };
    let views = vec![
        (json!("broken"), json!("mobile"), json!("light")),
        (json!("broken"), json!("desktop"), json!("light")),
    ];
    assert_eq!(broken(&first), views);
    let failures: Vec<_> = first["failedViews"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|view| texts(&view["diagnostics"]))
        .collect();
    assert_eq!(printed(&mut serve, "missing anchor", 2).await, failures);

    write(
        serve.root.path(),
        HOME,
        "---\ntitle: Home\n---\n<h1>Second</h1>",
    );
    let rebuilt = until(&serve, |state| {
        settled(state, json!({"number": 1, "state": "succeeded"}))
    })
    .await;
    assert!(rebuilt.get("failedRebuild").is_none());
    assert_eq!(broken(&rebuilt), views);
    assert!(rebuilt["revision"].as_u64() > first["revision"].as_u64());
    let document = "/static/mokly-generated/home/index.mobile.html";
    assert!(get(&serve, document).await.contains("Second"));
    let index = published(&serve).await;

    write(serve.root.path(), HOME, "---\ntitle: Broken");
    let failed = until(&serve, |state| {
        state["rebuild"] == json!({"number": 2, "state": "failed"})
    })
    .await;
    assert_eq!(failed["failedRebuild"]["number"], 2);
    let errors = texts(&failed["failedRebuild"]["diagnostics"]);
    assert_eq!(errors.len(), 1, "{failed}");
    assert_eq!(printed(&mut serve, HOME, 1).await, errors);
    assert!(
        errors[0].contains("[mokly/html-front-matter]"),
        "{errors:?}"
    );
    assert_eq!(get(&serve, "/mokly-viewer/index.json").await, index);
    assert!(get(&serve, document).await.contains("Second"));

    write(
        serve.root.path(),
        HOME,
        "---\ntitle: Home\n---\n<h1>Third</h1>",
    );
    let repaired = until(&serve, |state| {
        settled(state, json!({"number": 3, "state": "succeeded"}))
    })
    .await;
    assert!(repaired.get("failedRebuild").is_none());
    assert!(get(&serve, document).await.contains("Third"));
    stop(serve).await;
}

#[tokio::test]
async fn a_rebuild_reports_that_it_waits_for_its_delay() {
    let serve = start(r#"{"watch":{"debounceMs":600000}}"#, &BROKEN_VIEW).await;
    until(&serve, |state| settled(state, Value::Null)).await;
    write(
        serve.root.path(),
        HOME,
        "---\ntitle: Home\n---\n<h1>Second</h1>",
    );
    let waiting = until(&serve, |state| state["rebuild"] != Value::Null).await;
    assert_eq!(waiting["rebuild"], json!({"number": 1, "state": "waiting"}));
    assert!(waiting.get("failedRebuild").is_none());
    mcp_tests::assert_waiting_rebuild_line(&serve.url).await;
    stop(serve).await;
}
